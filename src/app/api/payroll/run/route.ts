import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/auth-server";
import { createServiceClient } from "@/lib/supabase/service";
import { logAction } from "@/lib/logging";
import { computeGrossPay, countAttendance } from "@/lib/payroll";
import { mapEmployeeRow, mapAttendanceRow } from "@/lib/types";
import { DEFAULT_ATTENDANCE_SETTINGS, type AttendanceSettings } from "@/lib/attendance-settings";

const bodySchema = z.object({
  periodStart: z.string().min(1),
  periodEnd: z.string().min(1),
});

/**
 * Run payroll for a period.
 *
 * Fixes several bugs vs. the original client-side useRunPayroll:
 *
 * C-1: No permission check existed — any authenticated user could run payroll.
 *
 * C-3: The original code deducted all unlinked advances regardless of whether
 * grossPay was sufficient to cover them. If advances > grossPay the shortfall
 * was silently written off — the advances were marked as "recovered" even
 * though only part of them actually reduced the employee's pay. Now advances
 * are only linked if they fit within the gross pay budget; excess advances
 * roll forward to the next run.
 *
 * C-4: No UNIQUE constraint on (period_start, period_end) — duplicate runs
 * double-deducted advances and generated duplicate payslips. The constraint
 * is added in the SQL migration; this route additionally does a preflight
 * check for a friendlier error. The loop is restructured to batch all inserts
 * so a mid-run failure leaves behind only the payroll_run header (which the
 * admin can delete as a draft), not a mix of some payslips and some missing.
 *
 * C-5: Monthly-salary employees with zero (or partially missing) attendance
 * records were paid in full for those days — computeGrossPay only treated an
 * EXPLICIT absent/half-day/leave mark as unpaid, so a day with no attendance
 * record at all was silently paid. Fixed in computeGrossPay itself (see
 * fix_payroll_bugs.sql) to treat any day in the period with no record as
 * unpaid, same as an explicit absence.
 *
 * H-8: The original code passed userEmail from the browser body; this route
 * derives the actor's email from the server session cookie.
 */
export async function POST(request: Request) {
  const { supabase, user } = await getServerUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (!user.perms.managePayroll) return NextResponse.json({ error: "No permission to run payroll" }, { status: 403 });

  const parsed = bodySchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 });
  const { periodStart, periodEnd } = parsed.data;

  if (periodStart >= periodEnd) {
    return NextResponse.json({ error: "Period start must be before period end" }, { status: 400 });
  }

  // Every table this run touches (employees, employee_attendance, employee_advances,
  // payroll_runs, payslips) is now write-locked for `authenticated`, and employees' salary
  // columns are only reachable with a service-role SELECT — see lockdown_hr_payroll_writes.sql
  // and lockdown_pin_hash_columns.sql. The managePayroll check above is what authorises all of
  // it; `supabase` (the caller's own session) is kept only for the audit-log write, so the
  // action is still attributed to the real actor rather than to the service role.
  const db = createServiceClient();
  if (!db) return NextResponse.json({ error: "Server is not configured to run payroll (missing service role key)" }, { status: 501 });

  // C-4 preflight: friendly error before hitting the DB UNIQUE constraint.
  // Any OVERLAP with an existing run is rejected, not just an exact period match. The
  // payroll_runs_period_unique constraint (fix_business_logic_bugs.sql) keys on the exact
  // (period_start, period_end) pair, so 1–30 Nov followed by 1–29 Nov both satisfied it:
  // piece-rate is protected by piece_rate_paid_at and advances by payslip_id, but salary and
  // overtime are recomputed in full, so the employee was paid a second near-full month on a
  // second legitimate-looking payslip with nothing flagging it.
  const { data: overlapping, error: overlapError } = await db
    .from("payroll_runs")
    .select("period_start, period_end")
    .lte("period_start", periodEnd)
    .gte("period_end", periodStart)
    .limit(1);
  if (overlapError) return NextResponse.json({ error: overlapError.message }, { status: 500 });
  if (overlapping && overlapping.length > 0) {
    const clash = overlapping[0];
    const samePeriod = clash.period_start === periodStart && clash.period_end === periodEnd;
    return NextResponse.json(
      {
        error: samePeriod
          ? `Payroll for ${periodStart} – ${periodEnd} was already run.`
          : `Payroll has already been run for ${clash.period_start} – ${clash.period_end}, which overlaps ${periodStart} – ${periodEnd}. Delete that run first, or pick a period that does not overlap it.`,
      },
      { status: 409 }
    );
  }

  // Create the run header.
  const { data: runRow, error: runError } = await db
    .from("payroll_runs")
    .insert({ period_start: periodStart, period_end: periodEnd, created_by: user.email, status: "draft" })
    .select()
    .single();
  if (runError) return NextResponse.json({ error: runError.message }, { status: 500 });
  const runId = runRow.id as string;

  let employeeCount = 0;

  try {
    const { data: employeeRows, error: empError } = await db
      .from("employees")
      .select("*")
      .eq("active", true);
    if (empError) throw empError;
    const employees = (employeeRows || []).map((r) => mapEmployeeRow(r));
    employeeCount = employees.length;

    // Flat rupees-per-hour OT rate (per the "flat OT rate" decision, not a multiplier of each
    // employee's own rate) — one shop-wide setting, read once for the whole run.
    const { data: attSettingRow } = await db.from("app_settings").select("value").eq("key", "attendanceSettings").maybeSingle();
    const attendanceSettings: AttendanceSettings = { ...DEFAULT_ATTENDANCE_SETTINGS, ...((attSettingRow?.value as Partial<AttendanceSettings>) || {}) };

    // Compute all payslips in memory first so the batch insert is all-or-nothing.
    type PayslipRow = {
      payroll_run_id: string;
      employee_id: string;
      present_days: number;
      absent_days: number;
      half_days: number;
      leave_days: number;
      gross_pay: number;
      piece_rate_pay: number;
      deductions: number;
      net_pay: number;
      hours_worked: number;
      overtime_hours: number;
      overtime_pay: number;
      status: string;
    };
    const payslipRows: PayslipRow[] = [];
    const advanceLinkMap: Map<string, string[]> = new Map(); // payslip placeholder → advance ids

    // Batch attendance/advances for every employee in this run into 2 queries total instead
    // of 2 per employee — a payroll run over a large roster was previously O(N) round trips.
    const employeeIds = employees.map((e) => e.id);
    // Both reads are error-checked: a swallowed failure here silently pays the wrong amount. A
    // failed attendance read makes every day "missing" so gross pay is ₹0 and the run reports
    // success having paid nobody; a failed advances read makes deductions 0, so outstanding
    // advances are paid out again as cash and deducted a second time next month.
    const [{ data: allAttRows, error: attError }, { data: allAdvanceRows, error: advError }] = await Promise.all([
      db.from("employee_attendance").select("*").in("employee_id", employeeIds).gte("date", periodStart).lte("date", periodEnd),
      db.from("employee_advances").select("*").in("employee_id", employeeIds).is("payslip_id", null).lte("date", periodEnd).order("date", { ascending: true }),
    ]);
    if (attError) throw attError;
    if (advError) throw advError;
    type AttRow = NonNullable<typeof allAttRows>[number];
    type AdvanceRow = NonNullable<typeof allAdvanceRows>[number];
    const attByEmployee = new Map<string, AttRow[]>();
    for (const row of allAttRows || []) {
      const list = attByEmployee.get(row.employee_id) || [];
      list.push(row);
      attByEmployee.set(row.employee_id, list);
    }
    const advancesByEmployee = new Map<string, AdvanceRow[]>();
    for (const row of allAdvanceRows || []) {
      const list = advancesByEmployee.get(row.employee_id) || [];
      list.push(row);
      advancesByEmployee.set(row.employee_id, list);
    }

    for (const employee of employees) {
      const attRows = attByEmployee.get(employee.id) || [];
      const attendance = attRows.map(mapAttendanceRow);

      // C-5: a monthly employee with no attendance data (or gaps in it) must not be paid for
      // days nobody recorded anything for — computeGrossPay itself now treats any day in the
      // period with no attendance record as unpaid, the all-missing case included, so no
      // special-case is needed here anymore.
      const counts = countAttendance(attendance);
      const grossPay = computeGrossPay(employee, periodStart, periodEnd, counts);

      // Hours/overtime are only ever populated by self-service checkout (Phase 2) — manual
      // attendance rows have hours_worked=null and overtime_hours=0, so they simply contribute
      // nothing here rather than needing separate handling.
      const totalHoursWorked = Math.round(attendance.reduce((s, a) => s + (a.hoursWorked || 0), 0) * 100) / 100;
      const totalOvertimeHours = Math.round(attendance.reduce((s, a) => s + (a.overtimeHours || 0), 0) * 100) / 100;
      const overtimePay = Math.round(totalOvertimeHours * attendanceSettings.otRatePerHour * 100) / 100;

      const advanceRows = advancesByEmployee.get(employee.id) || [];

      // C-3: Only link advances that fit within the gross pay + overtime budget.
      // Excess advances roll forward to the next payroll run instead of
      // being silently written off.
      let budgetLeft = grossPay + overtimePay;
      const advancesToLink: string[] = [];
      let actualDeductions = 0;

      for (const adv of advanceRows || []) {
        const amount = adv.amount || 0;
        if (budgetLeft >= amount) {
          budgetLeft -= amount;
          actualDeductions += amount;
          advancesToLink.push(adv.id);
        }
        // If a single advance exceeds the remaining budget, skip it — it will
        // be picked up in the next run when the employee has earned enough.
      }

      const netPay = Math.max(0, Math.round((grossPay + overtimePay - actualDeductions) * 100) / 100);

      const rowKey = employee.id;
      payslipRows.push({
        payroll_run_id: runId,
        employee_id: employee.id,
        present_days: counts.presentDays,
        absent_days: counts.absentDays,
        half_days: counts.halfDays,
        leave_days: counts.leaveDays,
        gross_pay: grossPay,
        piece_rate_pay: 0,
        deductions: actualDeductions,
        net_pay: netPay,
        hours_worked: totalHoursWorked,
        overtime_hours: totalOvertimeHours,
        overtime_pay: overtimePay,
        status: "draft",
      });
      advanceLinkMap.set(rowKey, advancesToLink);
    }

    // Batch insert all payslips — either all succeed or we clean up and fail.
    const { data: insertedPayslips, error: payslipError } = await db
      .from("payslips")
      .insert(payslipRows)
      .select("id, employee_id");
    if (payslipError) throw payslipError;

    // Link advances to their payslips. The error is checked rather than ignored: an unlinked
    // advance that was already deducted on this payslip still reads as outstanding, so the
    // next run deducts the same money a second time — the employee is short twice and the
    // books show the loan recovered twice. Throwing hands this to the catch below, which
    // deletes the run header so the admin gets a clean slate and can re-run it.
    for (const ps of insertedPayslips || []) {
      const ids = advanceLinkMap.get(ps.employee_id) || [];
      if (ids.length > 0) {
        const { error: linkError } = await db.from("employee_advances").update({ payslip_id: ps.id }).in("id", ids);
        if (linkError) throw linkError;
      }
    }
  } catch (err) {
    // Clean up the run header so the admin gets a clean slate.
    await db.from("payroll_runs").delete().eq("id", runId);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Payroll run failed" }, { status: 500 });
  }

  await logAction(supabase, user.email, `Payroll run generated: ${periodStart} to ${periodEnd} (${employeeCount} employees)`);
  return NextResponse.json({ ok: true, runId });
}

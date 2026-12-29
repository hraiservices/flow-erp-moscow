import { NextResponse } from "next/server";
import { flowServiceDb } from "@/lib/flow-db";
import { sendPushToEmails } from "@/lib/push";

/**
 * Daily cron (vercel.json): tells the owner and managers how many Business Flow orders are past
 * their due date, per flow. Stages marked "final" or with "Late" switched off never count.
 * Same CRON_SECRET auth as the other crons; safe to run twice (it only reads and notifies).
 */
export async function GET(req: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return NextResponse.json({ error: "CRON_SECRET is not configured." }, { status: 501 });
  if (req.headers.get("authorization") !== `Bearer ${cronSecret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = flowServiceDb();
  if (!db) return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is not configured." }, { status: 501 });

  const today = new Date().toISOString().slice(0, 10);
  const [{ data: stages }, { data: flows }] = await Promise.all([
    db.from("flow_stages").select("id, flow_id, is_final, counts_as_late"),
    db.from("business_flows").select("id, name"),
  ]);
  const lateStageIds = (stages ?? []).filter((s: { is_final: boolean; counts_as_late: boolean }) => s.counts_as_late && !s.is_final).map((s: { id: string }) => s.id);
  if (lateStageIds.length === 0) return NextResponse.json({ overdue: 0, notified: 0 });

  const { data: late, error } = await db.from("flow_items").select("flow_id").lt("due_date", today).in("stage_id", lateStageIds);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!late || late.length === 0) return NextResponse.json({ overdue: 0, notified: 0 });

  const perFlow = new Map<string, number>();
  for (const r of late as { flow_id: string }[]) perFlow.set(r.flow_id, (perFlow.get(r.flow_id) ?? 0) + 1);
  const names = new Map((flows ?? []).map((f: { id: string; name: string }) => [f.id, f.name]));
  const body = [...perFlow].map(([id, n]) => `${n} in ${names.get(id) ?? "a flow"}`).join(", ");

  const { data: people } = await db.from("user_roles").select("email").in("role", ["admin", "manager"]);
  const emails = (people ?? []).map((p: { email: string }) => p.email);
  const notified = await sendPushToEmails(emails, { title: `${late.length} overdue order${late.length === 1 ? "" : "s"}`, body, url: "/flow" });
  return NextResponse.json({ overdue: late.length, notified });
}

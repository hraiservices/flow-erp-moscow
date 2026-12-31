import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/auth-server";
import { flowServiceDb } from "@/lib/flow-db";
import { logAction } from "@/lib/logging";
import { normalizeFieldDefs, validateFieldValues } from "@/lib/flow-automations";

const bodySchema = z.object({
  fields: z.record(z.string(), z.unknown()).optional(),
  /** Money received on top of what is already recorded. */
  addPayment: z.number().positive().optional(),
  /** How and when the payment was received — kept in the payment ledger. */
  payMethod: z.string().max(40).optional(),
  note: z.string().max(500).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

/** Update an order's custom-field values and/or record a payment. */
export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const { supabase, user } = await getServerUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const parsed = bodySchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { fields, addPayment, payMethod, note, date } = parsed.data;
  if (addPayment !== undefined && !user.perms.managePayments) return NextResponse.json({ error: "No permission to record payments" }, { status: 403 });
  if (fields !== undefined && !user.perms.editOrder) return NextResponse.json({ error: "No permission to edit orders" }, { status: 403 });

  const db = flowServiceDb();
  if (!db) return NextResponse.json({ error: "Server is not configured — SUPABASE_SERVICE_ROLE_KEY is missing" }, { status: 501 });

  // The URL carries either the item id or its number (older screens only know the number).
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  const { data: item } = await db.from("flow_items").select("id, number, flow_id, amount, advance, fields").eq(isUuid ? "id" : "number", id).maybeSingle();
  if (!item) return NextResponse.json({ error: "Order not found" }, { status: 404 });

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (fields) {
    const { data: flow } = await db.from("business_flows").select("field_defs").eq("id", item.flow_id).maybeSingle();
    const defs = normalizeFieldDefs(flow?.field_defs);
    const err = validateFieldValues(defs, fields, defs.map((d) => d.key));
    if (err) return NextResponse.json({ error: err }, { status: 400 });
    const merged = { ...((item.fields ?? {}) as Record<string, unknown>) };
    for (const d of defs) if (fields[d.key] !== undefined) {
      if (fields[d.key] === "" || fields[d.key] === null) delete merged[d.key];
      else merged[d.key] = fields[d.key];
    }
    patch.fields = merged;
  }
  if (addPayment !== undefined) {
    const next = Number(item.advance) + addPayment;
    if (next > Number(item.amount) + 0.001) return NextResponse.json({ error: "That is more than the amount still due" }, { status: 400 });
    patch.advance = Math.round(next * 100) / 100;
  }

  const { error } = await db.from("flow_items").update(patch).eq("id", item.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (addPayment !== undefined) {
    // Ledger row behind the running total; a failure here must not undo the payment itself.
    await db.from("flow_payments").insert({ item_id: item.id, amount: addPayment, method: payMethod || "Cash", note: note || "", paid_on: date || new Date().toISOString().slice(0, 10), created_by: user.email });
    await logAction(supabase, user.email, `${item.number}: payment of ${addPayment} recorded`);
  }
  return NextResponse.json({ ok: true });
}

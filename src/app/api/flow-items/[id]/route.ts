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
});

/** Update an order's custom-field values and/or record a payment. */
export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const { supabase, user } = await getServerUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const parsed = bodySchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { fields, addPayment } = parsed.data;
  if (addPayment !== undefined && !user.perms.managePayments) return NextResponse.json({ error: "No permission to record payments" }, { status: 403 });
  if (fields !== undefined && !user.perms.editOrder) return NextResponse.json({ error: "No permission to edit orders" }, { status: 403 });

  const db = flowServiceDb();
  if (!db) return NextResponse.json({ error: "Server is not configured — SUPABASE_SERVICE_ROLE_KEY is missing" }, { status: 501 });

  const { data: item } = await db.from("flow_items").select("id, number, flow_id, amount, advance, fields").eq("id", id).maybeSingle();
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

  const { error } = await db.from("flow_items").update(patch).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (addPayment !== undefined) await logAction(supabase, user.email, `${item.number}: payment of ${addPayment} recorded`);
  return NextResponse.json({ ok: true });
}

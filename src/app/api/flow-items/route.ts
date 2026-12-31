import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/auth-server";
import { flowServiceDb } from "@/lib/flow-db";
import { logAction } from "@/lib/logging";
import { entryPatch, normalizeAutomations, normalizeFieldDefs, validateFieldValues } from "@/lib/flow-automations";

const bodySchema = z.object({
  flowId: z.string().uuid(),
  title: z.string().trim().min(1, "Enter a title").max(200),
  customerName: z.string().trim().max(120).optional().default(""),
  customerMobile: z.string().trim().max(30).optional().default(""),
  amount: z.number().min(0).optional().default(0),
  advance: z.number().min(0).optional().default(0),
  dueDate: z.string().nullable().optional(),
  assignedTo: z.string().trim().max(120).optional().default(""),
  notes: z.string().trim().max(2000).optional().default(""),
  fields: z.record(z.string(), z.unknown()).optional().default({}),
});

export async function POST(request: Request) {
  const { supabase, user } = await getServerUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (!user.perms.addOrder) return NextResponse.json({ error: "No permission to add orders" }, { status: 403 });

  const db = flowServiceDb();
  if (!db) return NextResponse.json({ error: "Server is not configured — SUPABASE_SERVICE_ROLE_KEY is missing" }, { status: 501 });

  const parsed = bodySchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid order" }, { status: 400 });
  const b = parsed.data;
  if (b.advance > b.amount) return NextResponse.json({ error: "Advance cannot be more than the amount" }, { status: 400 });

  const [{ data: flow }, { data: first }] = await Promise.all([
    db.from("business_flows").select("field_defs").eq("id", b.flowId).maybeSingle(),
    db.from("flow_stages").select("id, automations").eq("flow_id", b.flowId).order("position").limit(1).maybeSingle(),
  ]);
  if (!flow) return NextResponse.json({ error: "Flow not found" }, { status: 404 });
  if (!first) return NextResponse.json({ error: "This flow has no stages" }, { status: 400 });

  const defs = normalizeFieldDefs(flow.field_defs);
  const fieldErr = validateFieldValues(defs, b.fields);
  if (fieldErr) return NextResponse.json({ error: fieldErr }, { status: 400 });
  // Keep only values for fields that exist, so stray keys never reach the database.
  const fields = Object.fromEntries(defs.filter((d) => b.fields[d.key] !== undefined && b.fields[d.key] !== "").map((d) => [d.key, b.fields[d.key]]));

  // The first stage's automations apply on creation too, but never override what the user typed.
  const auto = entryPatch(normalizeAutomations(first.automations), new Date().toISOString().slice(0, 10));
  const dueDate = b.dueDate || auto.due_date || null;
  const assignedTo = b.assignedTo || auto.assigned_to || "";

  // A short sequential number; retried if two people create at the same moment.
  for (let attempt = 0; attempt < 4; attempt++) {
    const { count } = await db.from("flow_items").select("id", { count: "exact", head: true });
    const number = `BF-${String((count ?? 0) + 1 + attempt).padStart(5, "0")}`;
    const { data, error } = await db
      .from("flow_items")
      .insert({
        flow_id: b.flowId,
        stage_id: first.id,
        number,
        title: b.title,
        customer_name: b.customerName,
        customer_mobile: b.customerMobile,
        amount: b.amount,
        advance: b.advance,
        due_date: dueDate,
        assigned_to: assignedTo,
        notes: b.notes,
        fields,
        created_by: user.email,
      })
      .select("id, number")
      .single();
    if (error?.code === "23505") continue;
    if (error || !data) return NextResponse.json({ error: error?.message || "Create failed" }, { status: 500 });
    await db.from("flow_item_history").insert({ item_id: data.id, from_stage_id: null, to_stage_id: first.id, changed_by: user.email });
    await logAction(supabase, user.email, `Business flow order created: ${data.number} — ${b.title}`);
    return NextResponse.json({ id: data.id as string, number: data.number as string });
  }
  return NextResponse.json({ error: "Could not allocate an order number, please retry" }, { status: 409 });
}

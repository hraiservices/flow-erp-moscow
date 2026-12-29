import { NextResponse } from "next/server";
import { getServerUser } from "@/lib/auth-server";
import { flowServiceDb } from "@/lib/flow-db";
import { flowBodySchema, duplicateStageName, fieldProblems } from "@/lib/flow-validation";
import { logAction } from "@/lib/logging";

/** Create a flow with its stages. Only the account owner (admin) defines flows. */
export async function POST(request: Request) {
  const { supabase, user } = await getServerUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (user.role !== "admin") return NextResponse.json({ error: "Only the account owner can create flows" }, { status: 403 });

  const db = flowServiceDb();
  if (!db) return NextResponse.json({ error: "Server is not configured — SUPABASE_SERVICE_ROLE_KEY is missing" }, { status: 501 });

  const parsed = flowBodySchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid flow" }, { status: 400 });
  const body = parsed.data;
  const dup = duplicateStageName(body.stages);
  if (dup) return NextResponse.json({ error: dup }, { status: 400 });
  const fp = fieldProblems(body);
  if (fp) return NextResponse.json({ error: fp }, { status: 400 });

  const { count } = await db.from("business_flows").select("id", { count: "exact", head: true });
  const { data: flow, error } = await db
    .from("business_flows")
    .insert({ name: body.name, description: body.description, template: body.template, position: count ?? 0, field_defs: body.fieldDefs })
    .select("id")
    .single();
  if (error || !flow) return NextResponse.json({ error: error?.message || "Create failed" }, { status: 500 });

  const { error: stageErr } = await db.from("flow_stages").insert(
    body.stages.map((s, i) => ({ flow_id: flow.id, name: s.name, position: i, color: s.color, is_final: s.isFinal, is_paid: s.isPaid, counts_as_late: s.countsAsLate, automations: s.automations }))
  );
  if (stageErr) {
    await db.from("business_flows").delete().eq("id", flow.id);
    return NextResponse.json({ error: stageErr.message }, { status: 500 });
  }

  await logAction(supabase, user.email, `Business flow created: ${body.name} (${body.stages.length} stages)`);
  return NextResponse.json({ id: flow.id as string });
}

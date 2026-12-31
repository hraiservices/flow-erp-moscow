import { NextResponse } from "next/server";
import { getServerUser } from "@/lib/auth-server";
import { flowServiceDb } from "@/lib/flow-db";
import { flowBodySchema, duplicateStageName, fieldProblems } from "@/lib/flow-validation";
import { logAction } from "@/lib/logging";

/**
 * Replace a flow's name and stages. Stages with an id are renamed/recoloured/reordered in place
 * (their orders stay put); stages without one are new; existing stages missing from the list are
 * removed, and any orders in them must be moved elsewhere via `moves`.
 */
export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const { supabase, user } = await getServerUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (user.role !== "admin") return NextResponse.json({ error: "Only the account owner can edit flows" }, { status: 403 });

  const db = flowServiceDb();
  if (!db) return NextResponse.json({ error: "Server is not configured — SUPABASE_SERVICE_ROLE_KEY is missing" }, { status: 501 });

  const parsed = flowBodySchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid flow" }, { status: 400 });
  const body = parsed.data;
  const dup = duplicateStageName(body.stages);
  if (dup) return NextResponse.json({ error: dup }, { status: 400 });
  const fp = fieldProblems(body);
  if (fp) return NextResponse.json({ error: fp }, { status: 400 });

  const { data: existing, error: loadErr } = await db.from("flow_stages").select("id").eq("flow_id", id);
  if (loadErr) return NextResponse.json({ error: loadErr.message }, { status: 500 });
  const existingIds = new Set((existing ?? []).map((s: { id: string }) => s.id));
  if (body.stages.some((s) => s.id && !existingIds.has(s.id))) return NextResponse.json({ error: "A stage does not belong to this flow" }, { status: 400 });

  const keptIds = new Set(body.stages.filter((s) => s.id).map((s) => s.id as string));
  const removedIds = [...existingIds].filter((sid) => !keptIds.has(sid));

  // Every removed stage that still has orders needs a destination that survives the edit.
  if (removedIds.length) {
    const { data: used } = await db.from("flow_items").select("stage_id").eq("flow_id", id).in("stage_id", removedIds);
    const needMove = new Set((used ?? []).map((r: { stage_id: string }) => r.stage_id));
    for (const sid of needMove) {
      const target = body.moves[sid];
      if (!target || !keptIds.has(target)) return NextResponse.json({ error: "Choose where orders in a removed stage should move" }, { status: 400 });
    }
    for (const sid of needMove) {
      const { error } = await db.from("flow_items").update({ stage_id: body.moves[sid] }).eq("flow_id", id).eq("stage_id", sid);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  const { error: flowErr } = await db.from("business_flows").update({ name: body.name, description: body.description, field_defs: body.fieldDefs }).eq("id", id);
  if (flowErr) return NextResponse.json({ error: flowErr.message }, { status: 500 });

  for (const [i, s] of body.stages.entries()) {
    const row = { name: s.name, position: i, color: s.color, is_final: s.isFinal, is_paid: s.isPaid, counts_as_late: s.countsAsLate, automations: s.automations };
    const res = s.id ? await db.from("flow_stages").update(row).eq("id", s.id) : await db.from("flow_stages").insert({ ...row, flow_id: id });
    if (res.error) return NextResponse.json({ error: res.error.message }, { status: 500 });
  }
  if (removedIds.length) {
    const { error } = await db.from("flow_stages").delete().in("id", removedIds);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await logAction(supabase, user.email, `Business flow updated: ${body.name} (${body.stages.length} stages)`);
  return NextResponse.json({ ok: true });
}

/** Delete a flow — only when it has no orders, so nothing is lost silently. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const { supabase, user } = await getServerUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (user.role !== "admin") return NextResponse.json({ error: "Only the account owner can delete flows" }, { status: 403 });

  const db = flowServiceDb();
  if (!db) return NextResponse.json({ error: "Server is not configured — SUPABASE_SERVICE_ROLE_KEY is missing" }, { status: 501 });

  const { count } = await db.from("flow_items").select("id", { count: "exact", head: true }).eq("flow_id", id);
  if ((count ?? 0) > 0) return NextResponse.json({ error: `This flow still has ${count} order(s). Move or delete them first.` }, { status: 409 });

  const { error } = await db.from("business_flows").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logAction(supabase, user.email, `Business flow deleted: ${id}`);
  return NextResponse.json({ ok: true });
}

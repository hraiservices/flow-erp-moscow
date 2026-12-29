import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/auth-server";
import { flowServiceDb } from "@/lib/flow-db";
import { logAction } from "@/lib/logging";

const bodySchema = z.object({ stageId: z.string().uuid() });

/** Move an order to any stage of its own flow, recording who moved it and when. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const { supabase, user } = await getServerUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (!user.perms.changeStage) return NextResponse.json({ error: "No permission to change stages" }, { status: 403 });

  const db = flowServiceDb();
  if (!db) return NextResponse.json({ error: "Server is not configured — SUPABASE_SERVICE_ROLE_KEY is missing" }, { status: 501 });

  const parsed = bodySchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid stage" }, { status: 400 });

  const { data: item } = await db.from("flow_items").select("id, number, flow_id, stage_id").eq("id", id).maybeSingle();
  if (!item) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  if (item.stage_id === parsed.data.stageId) return NextResponse.json({ ok: true });

  const { data: target } = await db.from("flow_stages").select("id, name").eq("id", parsed.data.stageId).eq("flow_id", item.flow_id).maybeSingle();
  if (!target) return NextResponse.json({ error: "That stage is not part of this order's flow" }, { status: 400 });

  const { error } = await db.from("flow_items").update({ stage_id: target.id, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await db.from("flow_item_history").insert({ item_id: id, from_stage_id: item.stage_id, to_stage_id: target.id, changed_by: user.email });
  await logAction(supabase, user.email, `${item.number} moved to ${target.name}`);
  return NextResponse.json({ ok: true });
}

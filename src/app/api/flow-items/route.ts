import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/auth-server";
import { flowServiceDb } from "@/lib/flow-db";
import { logAction } from "@/lib/logging";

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

  const { data: first } = await db.from("flow_stages").select("id").eq("flow_id", b.flowId).order("position").limit(1).maybeSingle();
  if (!first) return NextResponse.json({ error: "This flow has no stages" }, { status: 400 });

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
        due_date: b.dueDate || null,
        assigned_to: b.assignedTo,
        notes: b.notes,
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

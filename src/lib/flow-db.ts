import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";

/** Untyped handles for the Business Flow tables, which are not in the generated database types.
 *  Server use only — the service client bypasses RLS, so every caller must authorize first. */
export function flowServiceDb(): SupabaseClient | null {
  return createServiceClient() as unknown as SupabaseClient | null;
}

/** One Business Flow item in the column shape older server code used for an `orders` row, with the
 *  stage resolved. `status` is "delivered" (or "payment" for the owner's paid stage) once the item is
 *  in a final stage, otherwise the stage's own name. */
export interface FlowOrderRow {
  itemId: string;
  /** The item number — what older code called the order id. */
  id: string;
  name: string;
  mobile: string;
  title: string;
  status: string;
  stage: string;
  isFinal: boolean;
  in_date: string;
  delivery_date: string | null;
  total: number;
  advance: number;
  balance: number;
  created_at: string;
}

/* eslint-disable @typescript-eslint/no-explicit-any -- flow tables are not in the generated types */
export async function fetchFlowOrderRows(db: SupabaseClient, opts: { mobile?: string; createdFrom?: string; createdTo?: string; numbers?: string[]; limit?: number } = {}): Promise<FlowOrderRow[]> {
  let q = db.from("flow_items").select("id, number, title, customer_name, customer_mobile, stage_id, amount, advance, due_date, created_at").order("created_at", { ascending: false }).limit(opts.limit ?? 5000);
  if (opts.mobile) q = q.eq("customer_mobile", opts.mobile);
  if (opts.createdFrom) q = q.gte("created_at", opts.createdFrom);
  if (opts.createdTo) q = q.lt("created_at", opts.createdTo);
  if (opts.numbers) q = q.in("number", opts.numbers);
  const [items, stages] = await Promise.all([q, db.from("flow_stages").select("id, name, is_final, is_paid")]);
  if (items.error) throw items.error;
  const stageById = new Map<string, any>((stages.data ?? []).map((s: any) => [s.id, s]));
  return (items.data ?? []).map((r: any) => {
    const st = stageById.get(r.stage_id);
    const total = Number(r.amount ?? 0);
    const advance = Number(r.advance ?? 0);
    return {
      itemId: r.id,
      id: r.number,
      name: r.customer_name || r.title || "",
      mobile: r.customer_mobile ?? "",
      title: r.title ?? "",
      status: st?.is_final ? (st.is_paid ? "payment" : "delivered") : (st?.name ?? ""),
      stage: st?.name ?? "",
      isFinal: !!st?.is_final,
      in_date: String(r.created_at ?? "").slice(0, 10),
      delivery_date: r.due_date ?? null,
      total,
      advance,
      balance: Math.max(0, total - advance),
      created_at: r.created_at,
    };
  });
}

export interface FlowPaymentRow {
  id: string;
  itemId: string;
  /** Item number (the old order id). */
  order_id: string;
  amount: number;
  method: string;
  note: string;
  paid_on: string;
  created_by: string | null;
  created_at: string;
}

/** Payments received between two instants (by the day they were received). */
export async function fetchFlowPayments(db: SupabaseClient, opts: { fromDate?: string; toDate?: string; limit?: number } = {}): Promise<FlowPaymentRow[]> {
  let q = db.from("flow_payments").select("id, item_id, amount, method, note, paid_on, created_by, created_at").order("created_at", { ascending: false }).limit(opts.limit ?? 5000);
  if (opts.fromDate) q = q.gte("paid_on", opts.fromDate);
  if (opts.toDate) q = q.lte("paid_on", opts.toDate);
  const { data, error } = await q;
  if (error) {
    // The ledger table is created by add_flow_payments.sql; before it is run there is simply nothing to show.
    if (error.code === "42P01" || /flow_payments/.test(error.message)) return [];
    throw error;
  }
  const ids = [...new Set((data ?? []).map((p: any) => p.item_id))];
  const { data: items } = ids.length ? await db.from("flow_items").select("id, number").in("id", ids) : { data: [] as any[] };
  const num = new Map<string, string>((items ?? []).map((i: any) => [i.id, i.number]));
  return (data ?? []).map((p: any) => ({ id: p.id, itemId: p.item_id, order_id: num.get(p.item_id) ?? p.item_id, amount: Number(p.amount), method: p.method || "Cash", note: p.note || "", paid_on: p.paid_on, created_by: p.created_by ?? null, created_at: p.created_at }));
}

/** Views a (typed) service client as an untyped one, for the Business Flow tables. */
export function asFlowDb(client: unknown): SupabaseClient {
  return client as SupabaseClient;
}

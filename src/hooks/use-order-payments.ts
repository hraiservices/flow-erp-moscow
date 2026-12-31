"use client";

import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { fetchAll } from "@/lib/fetch-all";
import type { OrderPayment } from "@/lib/types";

/* eslint-disable @typescript-eslint/no-explicit-any -- flow tables are not in the generated types yet */
async function fetchFlowPayments(): Promise<OrderPayment[]> {
  const db = createClient() as unknown as SupabaseClient;
  // Paged: PostgREST cuts a response at 1000 rows without saying so, which would silently shrink every total.
  const rows = await fetchAll((from, to) => db.from("flow_payments").select("*").order("created_at", { ascending: false }).range(from, to) as any);
  const { data: items } = await db.from("flow_items").select("id, number");
  const numberById = new Map<string, string>((items ?? []).map((i: any) => [i.id, i.number]));
  return (rows as any[]).map((r) => ({
    id: r.id,
    orderId: numberById.get(r.item_id) ?? r.item_id,
    amount: Number(r.amount),
    ptDiscount: 0,
    ptsRedeemed: 0,
    discount: 0,
    method: r.method || "Cash",
    note: r.note || "",
    createdBy: r.created_by ?? null,
    // The day the money was received (not the day it was typed in), so day-based reports line up.
    createdAt: r.paid_on ? `${r.paid_on}T12:00:00+03:00` : r.created_at,
  }));
}

/** Every payment received on Business Flow items, newest first — for reports that need the whole ledger. */
export function useAllOrderPayments() {
  return useQuery({ queryKey: ["order-payments", "all"], queryFn: fetchFlowPayments, staleTime: 15_000 });
}

/** Payments on one item (by its number). */
export function useOrderPayments(orderId: string) {
  return useQuery({
    queryKey: ["order-payments", orderId],
    queryFn: async () => (await fetchFlowPayments()).filter((p) => p.orderId === orderId),
    enabled: !!orderId,
  });
}

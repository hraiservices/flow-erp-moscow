"use client";

import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

/**
 * The topbar notification bell (rendered on EVERY authenticated page, not just the orders
 * screen) previously called useOrders(), which selects every heavy JSONB column (garments,
 * history, measurements, payments, pay_breakdown) — confirmed by a live performance audit as a
 * real over-fetch: the bell only ever reads id/name/status/deliveryDate/createdAt.
 *
 * Deliberate separate query key from useOrders() — this is NOT a lighter version of that same
 * cache entry, it's a genuinely different, much smaller payload so it doesn't force every page
 * in the app to pull the full order list just to show a badge count.
 */
export interface UrgentOrderSummary {
  id: string;
  name: string;
  status: string;
  deliveryDate: string;
  createdAt: string;
}

const SAFETY_LIMIT = 20_000;

/* eslint-disable @typescript-eslint/no-explicit-any -- flow tables are not in the generated types */
async function fetchUrgentOrdersSummary(): Promise<UrgentOrderSummary[]> {
  const db = createClient() as unknown as SupabaseClient;
  const [items, stages] = await Promise.all([
    db.from("flow_items").select("number, title, customer_name, stage_id, due_date, created_at").order("created_at", { ascending: false }).limit(SAFETY_LIMIT),
    db.from("flow_stages").select("id, is_final, is_paid"),
  ]);
  if (items.error) throw items.error;
  const stageById = new Map<string, any>((stages.data ?? []).map((s: any) => [s.id, s]));
  return (items.data ?? []).map((r: any) => {
    const st = stageById.get(r.stage_id);
    return {
      id: r.number,
      name: r.customer_name || r.title,
      // Coarse hint the bell understands: finished items are "delivered", everything else is open.
      status: st?.is_final ? (st.is_paid ? "payment" : "delivered") : "stitching",
      deliveryDate: r.due_date ?? "",
      createdAt: r.created_at,
    };
  });
}

export function useUrgentOrdersSummary() {
  return useQuery({
    queryKey: ["orders-summary"],
    queryFn: fetchUrgentOrdersSummary,
  });
}

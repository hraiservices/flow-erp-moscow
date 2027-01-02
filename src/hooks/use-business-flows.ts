"use client";

import { templateById } from "@/lib/flow-templates";
import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { mapFlowRows, mapItemRow, type BusinessFlow, type FlowItem } from "@/lib/flow-types";

const untyped = () => createClient() as unknown as SupabaseClient;

async function fetchFlows(): Promise<BusinessFlow[]> {
  const db = untyped();
  const [flows, stages] = await Promise.all([db.from("business_flows").select("*"), db.from("flow_stages").select("*")]);
  if (flows.error) throw flows.error;
  if (stages.error) throw stages.error;
  return mapFlowRows(flows.data ?? [], stages.data ?? []);
}

/** Every flow the owner has defined, each with its ordered stages. */
export function useBusinessFlows(enabled = true) {
  return useQuery({ queryKey: ["business-flows"], queryFn: fetchFlows, staleTime: 15_000, enabled });
}

async function fetchItems(): Promise<FlowItem[]> {
  const { data, error } = await untyped().from("flow_items").select("*").order("created_at", { ascending: false }).limit(20_000);
  if (error) throw error;
  return (data ?? []).map(mapItemRow);
}

/** True when any of the owner's flows was started from a Fashion / Tailoring template — the only
 *  businesses that get the "Tailor" role and garment-style wording. */
export function useFashionEnabled(): boolean {
  const { data: flows } = useBusinessFlows();
  return (flows ?? []).some((f) => templateById(f.template).category === "Fashion / Tailoring");
}

export function useFlowItems(enabled = true) {
  return useQuery({ queryKey: ["flow-items"], queryFn: fetchItems, staleTime: 10_000, enabled });
}

/** POST/PATCH/DELETE helper for the flow API routes — throws the server's error message. */
export async function flowApi<T = unknown>(url: string, method: "POST" | "PATCH" | "DELETE", body?: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json as T;
}

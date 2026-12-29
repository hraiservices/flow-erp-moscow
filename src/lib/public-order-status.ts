import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";
import { mapItemRow, mapStageRow, type FlowStage } from "@/lib/flow-types";

/** One step of an item's journey, in the order the owner defined the flow's stages. */
export interface PublicTimelineStep {
  name: string;
  color: string;
  done: boolean;
  /** When the item reached this step (empty if not yet / unknown). */
  when: string;
}

export interface PublicFlowItem {
  id: string;
  number: string;
  title: string;
  flowName: string;
  dueDate: string | null;
  total: number;
  advance: number;
  balance: number;
  stageName: string;
  stageColor: string;
  isFinal: boolean;
  timeline: PublicTimelineStep[];
}

export interface PublicCustomerOrderStatus {
  customerName: string;
  loyaltyPoints: number;
  items: PublicFlowItem[];
  shopName: string;
  shopPhone: string;
  shopLogoDataUrl: string | null;
  /** Outstanding balance on this customer's product-sales invoices (drafts excluded). */
  salesDue: number;
}

/* eslint-disable @typescript-eslint/no-explicit-any -- flow tables are not in the generated types yet */
/** The customer-facing tracking page: everything behind one customer's secret link token — their
 *  Business Flow items with each flow's own stage names, and what they still owe. Read with the
 *  service client because the page is public; the token is the only way in. Returns null for an
 *  unknown token. */
export async function fetchPublicOrderStatus(token: string, client?: SupabaseClient | null): Promise<PublicCustomerOrderStatus | null> {
  const db = (client ?? createServiceClient()) as SupabaseClient | null;
  if (!db) return null;
  if (!/^[0-9a-f-]{32,40}$/i.test(token)) return null;

  const { data: customer } = await db.from("customers").select("name, mobile, loyalty_points").eq("share_token", token).maybeSingle();
  if (!customer) return null;

  const [itemsRes, flowsRes, stagesRes, shopRes, invRes] = await Promise.all([
    db.from("flow_items").select("*").eq("customer_mobile", customer.mobile).order("created_at", { ascending: false }),
    db.from("business_flows").select("id, name"),
    db.from("flow_stages").select("*"),
    db.from("app_settings").select("value").eq("key", "shop").maybeSingle(),
    db.from("sales_invoices").select("id, total").eq("customer_mobile", customer.mobile).neq("doc_status", "draft"),
  ]);

  const flowName = new Map<string, string>((flowsRes.data ?? []).map((f: any) => [f.id, f.name]));
  const stagesByFlow = new Map<string, FlowStage[]>();
  for (const s of (stagesRes.data ?? []).map(mapStageRow)) stagesByFlow.set(s.flowId, [...(stagesByFlow.get(s.flowId) ?? []), s]);
  for (const list of stagesByFlow.values()) list.sort((a, b) => a.position - b.position);

  const rows = (itemsRes.data ?? []).map(mapItemRow);
  const historyRes = rows.length
    ? await db.from("flow_item_history").select("item_id, to_stage_id, changed_at").in("item_id", rows.map((r) => r.id)).order("changed_at", { ascending: true })
    : { data: [] as any[] };
  const reached = new Map<string, string>(); // `${itemId}|${stageId}` -> latest time
  for (const h of historyRes.data ?? []) reached.set(`${h.item_id}|${h.to_stage_id}`, h.changed_at);

  const items: PublicFlowItem[] = rows.map((r) => {
    const stages = stagesByFlow.get(r.flowId) ?? [];
    const idx = stages.findIndex((s) => s.id === r.stageId);
    const cur = stages[idx];
    return {
      id: r.id,
      number: r.number,
      title: r.title,
      flowName: flowName.get(r.flowId) ?? "",
      dueDate: r.dueDate,
      total: r.amount,
      advance: r.advance,
      balance: Math.max(0, r.amount - r.advance),
      stageName: cur?.name ?? "",
      stageColor: cur?.color ?? "#64748b",
      isFinal: !!cur?.isFinal,
      timeline: stages.map((s, i) => ({
        name: s.name,
        color: s.color,
        done: idx >= 0 && i <= idx,
        when: reached.get(`${r.id}|${s.id}`) ?? (i === 0 && idx >= 0 ? r.createdAt : ""),
      })),
    };
  });

  // Product-sales dues: invoice total minus credit notes minus payments, floored at 0 per invoice.
  let salesDue = 0;
  const invoices = invRes.data ?? [];
  if (invoices.length) {
    const ids = invoices.map((i: any) => i.id);
    const [credits, pays] = await Promise.all([
      db.from("sales_credit_notes").select("invoice_id, total").in("invoice_id", ids),
      db.from("sales_payments").select("invoice_id, amount").in("invoice_id", ids),
    ]);
    const sum = (rows: any[] | null, key: string, f: string) => {
      const m = new Map<string, number>();
      for (const r of rows ?? []) m.set(r[key], (m.get(r[key]) ?? 0) + Number(r[f] ?? 0));
      return m;
    };
    const c = sum(credits.data, "invoice_id", "total");
    const p = sum(pays.data, "invoice_id", "amount");
    for (const i of invoices as any[]) salesDue += Math.max(0, Math.max(0, Number(i.total) - (c.get(i.id) ?? 0)) - (p.get(i.id) ?? 0));
  }

  const shop = (shopRes.data?.value ?? {}) as { name?: string; phone?: string; logoDataUrl?: string };
  return {
    customerName: customer.name || "",
    loyaltyPoints: Number(customer.loyalty_points ?? 0),
    items,
    shopName: shop.name ?? "",
    shopPhone: shop.phone ?? "",
    shopLogoDataUrl: shop.logoDataUrl || null,
    salesDue,
  };
}

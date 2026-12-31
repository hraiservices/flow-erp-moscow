import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { istDateString } from "@/lib/ist-date";
import { isOpenStage } from "@/lib/lead-stages";
import { orderRisks } from "@/lib/order-risk";
import { addDaysIso } from "@/lib/work-tasks";

export interface BriefingSummary {
  overdueOrders: { count: number; balance: number };
  overdueInvoices: { count: number; balance: number };
  newOrdersToday: number;
  newInvoicesToday: number;
  collectedToday: number;
  lowStockCount: number;
  /** Open orders past, or too close to, their delivery date for the stage they are at. */
  ordersAtRisk: number;
  /** Lead follow-up tasks due today or overdue. */
  leadFollowUpsDue: number;
  /** Open leads with no activity for 7+ days. */
  quietLeads: number;
  newLeadsToday: number;
  date: string;
}

/**
 * Read-only aggregation for the daily AI briefing — reads Business Flow items and the existing
 * v_chatbot_invoices view (built for the AI Copilot) rather than re-deriving the same
 * overdue/balance logic a second time. Runs with the service-role client since the cron
 * route that calls this has no logged-in session.
 */
export async function buildBriefingSummary(supabase: SupabaseClient<Database>): Promise<BriefingSummary> {
  const today = istDateString();

  // Business Flow tables are not in the generated types, so they go through an untyped handle.
  const flow = supabase as unknown as SupabaseClient;
  const [ordersRes, stagesRes, invoicesRes, paymentsTodayRes, rawMaterialsRes, productsRes, ledgerRes] = await Promise.all([
    flow.from("flow_items").select("amount, advance, due_date, stage_id, created_at"),
    flow.from("flow_stages").select("id, is_final, counts_as_late"),
    supabase.from("v_chatbot_invoices").select("balance, is_overdue, created_at"),
    supabase.from("sales_payments").select("amount").eq("date", today),
    supabase.from("raw_materials").select("id, low_stock_alert"),
    supabase.from("products").select("id, low_stock_alert"),
    supabase.from("inventory_ledger").select("item_type, item_id, movement"),
  ]);

  const stages = new Map<string, { is_final: boolean; counts_as_late: boolean }>((stagesRes.data || []).map((x: { id: string; is_final: boolean; counts_as_late: boolean }) => [x.id, x]));
  const orders = (ordersRes.data || []).map((i: { amount: number; advance: number; due_date: string | null; stage_id: string; created_at: string }) => {
    const st = stages.get(i.stage_id);
    return {
      balance: Math.max(0, Number(i.amount || 0) - Number(i.advance || 0)),
      is_overdue: !!i.due_date && i.due_date < today && !!st && st.counts_as_late && !st.is_final,
      created_at: i.created_at,
    };
  });
  const invoices = invoicesRes.data || [];
  const overdueOrders = orders.filter((o) => o.is_overdue && o.balance > 0);
  const overdueInvoices = invoices.filter((i) => i.is_overdue);
  const newOrdersToday = orders.filter((o) => (o.created_at || "").slice(0, 10) === today).length;
  const newInvoicesToday = invoices.filter((i) => (i.created_at || "").slice(0, 10) === today).length;
  const collectedToday = (paymentsTodayRes.data || []).reduce((s, p) => s + (p.amount || 0), 0);

  const stockByItem = new Map<string, number>();
  (ledgerRes.data || []).forEach((row) => {
    const key = `${row.item_type}:${row.item_id}`;
    stockByItem.set(key, (stockByItem.get(key) || 0) + (row.movement || 0));
  });
  const lowRawMaterials = (rawMaterialsRes.data || []).filter((m) => m.low_stock_alert > 0 && (stockByItem.get(`raw_material:${m.id}`) || 0) <= m.low_stock_alert).length;
  const lowProducts = (productsRes.data || []).filter((p) => p.low_stock_alert > 0 && (stockByItem.get(`product:${p.id}`) || 0) <= p.low_stock_alert).length;

  // Leads and delivery risk are extras: a failure here must never stop the briefing itself.
  let ordersAtRisk = 0;
  let leadFollowUpsDue = 0;
  let quietLeads = 0;
  let newLeadsToday = 0;
  try {
    const [openItemsRes, leadsRes, followUpsRes] = await Promise.all([
      flow.from("flow_items").select("id, number, title, stage_id, due_date").not("due_date", "is", null).lte("due_date", addDaysIso(today, 1)).limit(500),
      supabase.from("leads").select("stage, updated_at, created_at").limit(5000),
      supabase.from("work_tasks").select("id").eq("link_type", "lead").not("status", "in", "(done,cancelled)").lte("due_date", today).limit(1000),
    ]);
    ordersAtRisk = orderRisks(
      (openItemsRes.data || []).map((i: { id: string; number: string; title: string; stage_id: string; due_date: string }) => ({
        id: i.id,
        name: i.title || i.number,
        status: "",
        delivery_date: i.due_date,
        open: !stages.get(i.stage_id)?.is_final,
      })),
      today
    ).length;
    const staleCutoff = `${addDaysIso(today, -7)}T00:00:00Z`;
    const leads = leadsRes.data || [];
    quietLeads = leads.filter((l) => isOpenStage(l.stage) && l.updated_at < staleCutoff).length;
    newLeadsToday = leads.filter((l) => (l.created_at || "").slice(0, 10) === today).length;
    leadFollowUpsDue = (followUpsRes.data || []).length;
  } catch {
    /* leave the extras at zero */
  }

  return {
    ordersAtRisk,
    leadFollowUpsDue,
    quietLeads,
    newLeadsToday,
    overdueOrders: { count: overdueOrders.length, balance: overdueOrders.reduce((s, o) => s + (o.balance || 0), 0) },
    overdueInvoices: { count: overdueInvoices.length, balance: overdueInvoices.reduce((s, i) => s + (i.balance || 0), 0) },
    newOrdersToday,
    newInvoicesToday,
    collectedToday,
    lowStockCount: lowRawMaterials + lowProducts,
    date: today,
  };
}

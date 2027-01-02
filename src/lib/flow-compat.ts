import type { Order } from "@/lib/types";
import type { BusinessFlow, FlowItem, FlowStage } from "@/lib/flow-types";

/**
 * Business Flow items shown through the older `Order` shape.
 *
 * The money screens (aging, collections, customer balances, monthly P&L, payments, day book,
 * loyalty, the customer page…) were written against `Order`. Instead of rewriting each of them,
 * `useOrders()` / `useOrdersLight()` now return the owner's Business Flow items in that shape, so
 * every one of those screens reads the live data. Only the fields those screens actually use are
 * meaningful here: id (the item number), customer, dates, total/advance/balance, cancelled.
 * Tailoring-only fields (garments, measurements, rework, tailor…) are empty.
 *
 * `status` is only a coarse hint for old code: a final stage is "delivered" ("payment" when the
 * owner marked it as the paid stage), the first stage "received", anything between "stitching".
 */
export function flowItemToOrder(item: FlowItem, stage: FlowStage | undefined, firstStageId: string | undefined): Order {
  const status = stage?.isFinal ? (stage.isPaid ? "payment" : "delivered") : item.stageId === firstStageId ? "received" : "stitching";
  const inDate = (item.createdAt || "").slice(0, 10);
  return {
    id: item.number,
    title: item.title,
    name: item.customerName || item.title,
    mobile: item.customerMobile,
    inDate,
    deliveryDate: item.dueDate ?? "",
    inTime: "",
    deliveryTime: "",
    garments: [],
    total: item.amount,
    advance: item.advance,
    balance: Math.max(0, item.amount - item.advance),
    tailor: "",
    status,
    special: item.notes,
    history: [],
    measurements: {},
    images: [],
    audios: [],
    videos: [],
    payments: [],
    payBreakdown: null,
    orderType: "new",
    bookingSource: "",
    fabricCost: 0,
    otherCost: 0,
    cancelledAt: null,
    cancelledBy: null,
    cancelReason: "",
    reworkFlag: false,
    reworkReason: "",
    reworkFlaggedBy: null,
    reworkFlaggedAt: null,
    reworkCount: 0,
    readyAt: null,
    payablesConfirmedAt: null,
    payablesConfirmedBy: null,
    pieceRatePaidAt: null,
    rawStatus: status,
    createdAt: item.createdAt,
    groupId: null,
    leadId: null,
    measurementProfileId: null,
    measurementProfileName: null,
    materials: [],
    materialsNote: "",
  };
}

export function flowItemsToOrders(items: FlowItem[], flows: BusinessFlow[]): Order[] {
  const stages = new Map<string, FlowStage>();
  const firstStage = new Map<string, string>();
  for (const f of flows) {
    firstStage.set(f.id, f.stages[0]?.id ?? "");
    for (const s of f.stages) stages.set(s.id, s);
  }
  return items.map((i) => flowItemToOrder(i, stages.get(i.stageId), firstStage.get(i.flowId)));
}

import { describe, it, expect } from "vitest";
import { flowItemsToOrders } from "./flow-compat";
import { NO_AUTOMATIONS } from "./flow-automations";
import type { BusinessFlow, FlowItem } from "./flow-types";

const stage = (id: string, position: number, extra: Partial<BusinessFlow["stages"][number]> = {}) => ({ id, flowId: "f", name: id, position, color: "#000", isFinal: false, isPaid: false, countsAsLate: true, automations: NO_AUTOMATIONS, ...extra });
const flow: BusinessFlow = { id: "f", name: "F", description: "", template: "blank", position: 0, fieldDefs: [], stages: [stage("a", 0), stage("b", 1), stage("c", 2, { isFinal: true }), stage("d", 3, { isFinal: true, isPaid: true })] };
const item = (stageId: string, over: Partial<FlowItem> = {}): FlowItem => ({ id: "i", flowId: "f", stageId, number: "N-1", title: "T", customerName: "Asha", customerMobile: "9", amount: 1000, advance: 400, dueDate: "2026-12-01", assignedTo: "", notes: "", fields: {}, createdAt: "2026-11-05T10:00:00Z", ...over });

describe("flowItemsToOrders", () => {
  it("carries money, customer and dates across", () => {
    const [o] = flowItemsToOrders([item("a")], [flow]);
    expect(o).toMatchObject({ id: "N-1", name: "Asha", mobile: "9", total: 1000, advance: 400, balance: 600, inDate: "2026-11-05", deliveryDate: "2026-12-01" });
  });
  it("maps stage position to a coarse status", () => {
    const s = flowItemsToOrders([item("a"), item("b"), item("c"), item("d")], [flow]).map((o) => o.status);
    expect(s).toEqual(["received", "stitching", "delivered", "payment"]);
  });
  it("never reports a negative balance", () => {
    expect(flowItemsToOrders([item("a", { advance: 1500 })], [flow])[0].balance).toBe(0);
  });
});

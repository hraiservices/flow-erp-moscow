import { describe, expect, it } from "vitest";
import { NO_AUTOMATIONS, addDays, checkEntry, entryPatch, fieldKeyFromLabel, normalizeAutomations, renderMessage, validateFieldValues, whatsappLink, type FieldDef } from "./flow-automations";

const defs: FieldDef[] = [
  { key: "address", label: "Address", type: "text", required: true, options: [] },
  { key: "size", label: "Size", type: "dropdown", required: false, options: ["S", "M"] },
];
const item = { amount: 100, advance: 40, fields: {} as Record<string, unknown> };

describe("checkEntry", () => {
  it("enforces payment, fields and roles", () => {
    expect(checkEntry("Paid", { ...NO_AUTOMATIONS, requirePayment: "full" }, item, defs, "admin")).toMatch(/full amount/);
    expect(checkEntry("Paid", { ...NO_AUTOMATIONS, requirePayment: "full" }, { ...item, advance: 100 }, defs, "admin")).toBeNull();
    expect(checkEntry("Packed", { ...NO_AUTOMATIONS, requirePayment: "advance" }, { ...item, advance: 0 }, defs, "admin")).toMatch(/advance/);
    expect(checkEntry("Shipped", { ...NO_AUTOMATIONS, requiredFields: ["address"] }, item, defs, "admin")).toMatch(/Address/);
    expect(checkEntry("Shipped", { ...NO_AUTOMATIONS, requiredFields: ["address"] }, { ...item, fields: { address: "x" } }, defs, "admin")).toBeNull();
    expect(checkEntry("QC", { ...NO_AUTOMATIONS, allowedRoles: ["manager"] }, item, defs, "sales")).toMatch(/Only manager/);
  });
});

describe("helpers", () => {
  it("validates field values", () => {
    expect(validateFieldValues(defs, {})).toMatch(/Address/);
    expect(validateFieldValues(defs, { address: "a", size: "XL" })).toMatch(/listed choices/);
    expect(validateFieldValues(defs, { address: "a", size: "M" })).toBeNull();
  });
  it("sets assignee and due date on entry", () => {
    expect(entryPatch({ ...NO_AUTOMATIONS, defaultAssignee: " Sam ", dueInDays: 3 }, "2026-12-30")).toEqual({ assigned_to: "Sam", due_date: "2027-01-02" });
    expect(addDays("2026-02-27", 2)).toBe("2026-03-01");
  });
  it("normalizes old rows, keys, messages and links", () => {
    expect(normalizeAutomations(null)).toEqual(NO_AUTOMATIONS);
    expect(fieldKeyFromLabel(" Delivery address! ")).toBe("delivery_address");
    expect(renderMessage("Hi {customer}, {number} is {stage}", { customer: "", number: "BF-1", title: "t", stage: "Ready" })).toBe("Hi there, BF-1 is Ready");
    expect(whatsappLink("+7 (900) 123-45-67", "hi")).toBe("https://wa.me/79001234567?text=hi");
    expect(whatsappLink("12", "hi")).toBeNull();
  });
});

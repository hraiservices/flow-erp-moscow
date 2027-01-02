/** Per-stage automations and per-flow custom fields for Business Flow. Pure logic, shared by the
 *  API routes (enforcement) and the UI (editing, preview). */

export type FieldType = "text" | "number" | "date" | "dropdown" | "yesno";

export interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  required: boolean;
  /** Choices for a dropdown. */
  options: string[];
}

export const FIELD_TYPE_LABELS: Record<FieldType, string> = { text: "Text", number: "Number", date: "Date", dropdown: "Dropdown", yesno: "Yes / No" };

export type PaymentRule = "none" | "advance" | "full";

export interface StageAutomations {
  /** Block entering this stage until this much is paid: any advance, or the full amount. */
  requirePayment: PaymentRule;
  /** Field keys that must be filled before an order can enter this stage. */
  requiredFields: string[];
  /** Roles allowed to move an order INTO this stage. Empty = anyone who may change stages. */
  allowedRoles: string[];
  /** Assigned to this person when an order enters the stage (blank = leave as is). */
  defaultAssignee: string;
  /** Due date set to today + N days on entering the stage (null = leave as is). */
  dueInDays: number | null;
  /** WhatsApp message offered to send the customer on entering the stage; blank = off.
   *  Placeholders: {customer} {number} {title} {stage} */
  whatsappMessage: string;
}

export const NO_AUTOMATIONS: StageAutomations = { requirePayment: "none", requiredFields: [], allowedRoles: [], defaultAssignee: "", dueInDays: null, whatsappMessage: "" };

export const ROLE_CHOICES = ["admin", "manager", "sales", "staff", "tailor"] as const;

/** Fills in anything missing, so rows saved before an option existed still load. */
export function normalizeAutomations(raw: unknown): StageAutomations {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<StageAutomations>;
  return {
    requirePayment: r.requirePayment === "advance" || r.requirePayment === "full" ? r.requirePayment : "none",
    requiredFields: Array.isArray(r.requiredFields) ? r.requiredFields.filter((x): x is string => typeof x === "string") : [],
    allowedRoles: Array.isArray(r.allowedRoles) ? r.allowedRoles.filter((x): x is string => typeof x === "string") : [],
    defaultAssignee: typeof r.defaultAssignee === "string" ? r.defaultAssignee : "",
    dueInDays: typeof r.dueInDays === "number" && Number.isFinite(r.dueInDays) && r.dueInDays >= 0 ? Math.floor(r.dueInDays) : null,
    whatsappMessage: typeof r.whatsappMessage === "string" ? r.whatsappMessage : "",
  };
}

/** A machine key from a label: "Delivery address" -> "delivery_address". */
export function fieldKeyFromLabel(label: string): string {
  return label.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
}

export function normalizeFieldDefs(raw: unknown): FieldDef[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((f): f is Record<string, unknown> => !!f && typeof f === "object")
    .map((f) => ({
      key: String(f.key ?? ""),
      label: String(f.label ?? ""),
      type: (["text", "number", "date", "dropdown", "yesno"] as const).includes(f.type as FieldType) ? (f.type as FieldType) : "text",
      required: !!f.required,
      options: Array.isArray(f.options) ? f.options.map(String) : [],
    }))
    .filter((f) => f.key && f.label);
}

const isFilled = (v: unknown) => v !== undefined && v !== null && String(v).trim() !== "";

/** Checks submitted custom-field values against the flow's definitions. Returns an error or null. */
export function validateFieldValues(defs: FieldDef[], values: Record<string, unknown>, onlyKeys?: string[]): string | null {
  for (const d of defs) {
    if (onlyKeys && !onlyKeys.includes(d.key)) continue;
    const v = values[d.key];
    if (d.required && !onlyKeys && !isFilled(v)) return `“${d.label}” is required`;
    if (!isFilled(v)) continue;
    if (d.type === "number" && !Number.isFinite(Number(v))) return `“${d.label}” must be a number`;
    if (d.type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(String(v))) return `“${d.label}” must be a date`;
    if (d.type === "dropdown" && !d.options.includes(String(v))) return `“${d.label}” must be one of the listed choices`;
    if (d.type === "yesno" && v !== true && v !== false && v !== "yes" && v !== "no") return `“${d.label}” must be Yes or No`;
  }
  return null;
}

export interface EntryItem {
  amount: number;
  advance: number;
  fields: Record<string, unknown>;
}

/** Whether an order may enter a stage. Returns the reason it may not, or null. */
export function checkEntry(stageName: string, auto: StageAutomations, item: EntryItem, defs: FieldDef[], role: string): string | null {
  if (auto.allowedRoles.length > 0 && !auto.allowedRoles.includes(role)) return `Only ${auto.allowedRoles.join(" / ")} can move orders into “${stageName}”`;
  if (auto.requirePayment === "full" && item.advance < item.amount) return `“${stageName}” needs the full amount paid first`;
  if (auto.requirePayment === "advance" && item.advance <= 0) return `“${stageName}” needs an advance payment first`;
  if (auto.requiredFields.length > 0) {
    const missing = auto.requiredFields.filter((k) => !isFilled(item.fields[k]));
    if (missing.length > 0) {
      const names = missing.map((k) => defs.find((d) => d.key === k)?.label ?? k);
      return `Fill in ${names.join(", ")} before moving to “${stageName}”`;
    }
  }
  return null;
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Column changes to apply when an order enters a stage. */
export function entryPatch(auto: StageAutomations, today: string): { assigned_to?: string; due_date?: string } {
  const patch: { assigned_to?: string; due_date?: string } = {};
  if (auto.defaultAssignee.trim()) patch.assigned_to = auto.defaultAssignee.trim();
  if (auto.dueInDays !== null) patch.due_date = addDays(today, auto.dueInDays);
  return patch;
}

export function renderMessage(template: string, vars: { customer: string; number: string; title: string; stage: string }): string {
  return template
    .replaceAll("{customer}", vars.customer || "there")
    .replaceAll("{number}", vars.number)
    .replaceAll("{title}", vars.title)
    .replaceAll("{stage}", vars.stage);
}

/** wa.me link for any country: digits only, the customer's number in international format. */
export function whatsappLink(mobile: string, message: string): string | null {
  const digits = mobile.replace(/\D/g, "");
  if (digits.length < 7) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

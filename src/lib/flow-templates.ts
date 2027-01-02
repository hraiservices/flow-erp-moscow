/** Starter flows offered by the first-run setup wizard. The owner can edit everything afterwards. */
import { NO_AUTOMATIONS, type StageAutomations } from "@/lib/flow-automations";

export interface StageDraft {
  /** Existing stage id when editing; absent for a new stage. */
  id?: string;
  name: string;
  color: string;
  isFinal: boolean;
  isPaid: boolean;
  countsAsLate: boolean;
  automations: StageAutomations;
}

export interface FlowTemplate {
  id: string;
  name: string;
  description: string;
  flowName: string;
  stages: StageDraft[];
}

export const STAGE_COLORS = ["#6366f1", "#0ea5e9", "#14b8a6", "#22c55e", "#eab308", "#f97316", "#ef4444", "#a855f7", "#64748b"] as const;

function stages(...rows: [name: string, flags?: Partial<Pick<StageDraft, "isFinal" | "isPaid" | "countsAsLate">>][]): StageDraft[] {
  return rows.map(([name, flags], i) => ({
    name,
    color: STAGE_COLORS[i % STAGE_COLORS.length],
    isFinal: false,
    isPaid: false,
    countsAsLate: true,
    automations: NO_AUTOMATIONS,
    ...flags,
  }));
}

export const FLOW_TEMPLATES: FlowTemplate[] = [
  {
    id: "retail",
    name: "Retail / Sales order",
    description: "Take an order, prepare it, hand it over and get paid.",
    flowName: "Sales Orders",
    stages: stages(["New"], ["Confirmed"], ["Packed"], ["Shipped"], ["Delivered", { isFinal: true }], ["Paid", { isFinal: true, isPaid: true, countsAsLate: false }]),
  },
  {
    id: "restaurant",
    name: "Restaurant / Food",
    description: "From order to table or doorstep.",
    flowName: "Food Orders",
    stages: stages(["Ordered"], ["Preparing"], ["Ready"], ["Served", { isFinal: true }], ["Paid", { isFinal: true, isPaid: true, countsAsLate: false }]),
  },
  {
    id: "services",
    name: "Services / Projects",
    description: "Enquiry through quote, work and invoice.",
    flowName: "Service Jobs",
    stages: stages(["Enquiry"], ["Quoted"], ["Approved"], ["In progress"], ["Completed", { isFinal: true }], ["Invoiced & paid", { isFinal: true, isPaid: true, countsAsLate: false }]),
  },
  {
    id: "manufacturing",
    name: "Manufacturing / Production",
    description: "Plan, produce, check quality and dispatch.",
    flowName: "Production Orders",
    stages: stages(["Planned"], ["Materials ready"], ["In production"], ["Quality check"], ["Dispatched", { isFinal: true }], ["Paid", { isFinal: true, isPaid: true, countsAsLate: false }]),
  },
  {
    id: "repair",
    name: "Repair / Maintenance",
    description: "Receive an item, diagnose, fix and return it.",
    flowName: "Repair Jobs",
    stages: stages(["Received"], ["Diagnosis"], ["Awaiting approval"], ["Repairing"], ["Ready for pickup"], ["Returned", { isFinal: true }], ["Paid", { isFinal: true, isPaid: true, countsAsLate: false }]),
  },
  {
    id: "tailoring",
    name: "Fashion / Tailoring",
    description: "Custom garments from order to delivery.",
    flowName: "Tailoring Orders",
    stages: stages(["Received"], ["Cutting"], ["Stitching"], ["Finishing"], ["Ready"], ["Delivered", { isFinal: true }], ["Paid", { isFinal: true, isPaid: true, countsAsLate: false }]),
  },
  {
    id: "blank",
    name: "Blank — build my own",
    description: "Start with a minimal flow and define every stage yourself.",
    flowName: "My Flow",
    stages: stages(["To do"], ["In progress"], ["Done", { isFinal: true }]),
  },
];

export function templateById(id: string): FlowTemplate {
  return FLOW_TEMPLATES.find((t) => t.id === id) ?? FLOW_TEMPLATES[FLOW_TEMPLATES.length - 1];
}

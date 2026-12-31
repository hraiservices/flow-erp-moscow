import { normalizeAutomations, normalizeFieldDefs, type FieldDef, type StageAutomations } from "@/lib/flow-automations";

export interface FlowStage {
  id: string;
  flowId: string;
  name: string;
  position: number;
  color: string;
  isFinal: boolean;
  isPaid: boolean;
  countsAsLate: boolean;
  automations: StageAutomations;
}

export interface BusinessFlow {
  id: string;
  name: string;
  description: string;
  template: string;
  position: number;
  fieldDefs: FieldDef[];
  stages: FlowStage[];
}

export interface FlowItem {
  id: string;
  flowId: string;
  stageId: string;
  number: string;
  title: string;
  customerName: string;
  customerMobile: string;
  amount: number;
  advance: number;
  dueDate: string | null;
  assignedTo: string;
  notes: string;
  fields: Record<string, unknown>;
  createdAt: string;
}

/* eslint-disable @typescript-eslint/no-explicit-any -- rows come straight from Supabase before the tables are in the generated types */
export function mapStageRow(r: any): FlowStage {
  return { id: r.id, flowId: r.flow_id, name: r.name, position: r.position, color: r.color, isFinal: !!r.is_final, isPaid: !!r.is_paid, countsAsLate: !!r.counts_as_late, automations: normalizeAutomations(r.automations) };
}

export function mapFlowRows(flows: any[], stages: any[]): BusinessFlow[] {
  const byFlow = new Map<string, FlowStage[]>();
  for (const s of stages.map(mapStageRow)) byFlow.set(s.flowId, [...(byFlow.get(s.flowId) ?? []), s]);
  return flows
    .map((f) => ({
      id: f.id as string,
      name: f.name as string,
      description: (f.description ?? "") as string,
      template: (f.template ?? "blank") as string,
      position: (f.position ?? 0) as number,
      fieldDefs: normalizeFieldDefs(f.field_defs),
      stages: (byFlow.get(f.id) ?? []).sort((a, b) => a.position - b.position),
    }))
    .sort((a, b) => a.position - b.position);
}

export function mapItemRow(r: any): FlowItem {
  return {
    id: r.id,
    flowId: r.flow_id,
    stageId: r.stage_id,
    number: r.number,
    title: r.title,
    customerName: r.customer_name ?? "",
    customerMobile: r.customer_mobile ?? "",
    amount: Number(r.amount ?? 0),
    advance: Number(r.advance ?? 0),
    dueDate: r.due_date ?? null,
    assignedTo: r.assigned_to ?? "",
    notes: r.notes ?? "",
    fields: (r.fields && typeof r.fields === "object" ? r.fields : {}) as Record<string, unknown>,
    createdAt: r.created_at,
  };
}

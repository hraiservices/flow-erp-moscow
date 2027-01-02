"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { STAGE_COLORS, type StageDraft } from "@/lib/flow-templates";
import { FIELD_TYPE_LABELS, NO_AUTOMATIONS, ROLE_CHOICES, type FieldDef, type FieldType, type StageAutomations } from "@/lib/flow-automations";

export interface FlowDraft {
  name: string;
  description: string;
  stages: StageDraft[];
  fieldDefs: FieldDef[];
}

/** An existing stage the owner has removed, and how many orders it still holds. */
interface Removed {
  id: string;
  name: string;
  count: number;
}

export interface FlowEditorProps {
  initial: FlowDraft;
  /** Orders per existing stage id — used to ask where orders go when a stage is removed. */
  itemCounts?: Record<string, number>;
  /** Offer the "Tailor" role in stage rules — only for Fashion / Tailoring flows. */
  showTailor?: boolean;
  saveLabel?: string;
  busy?: boolean;
  onSave: (draft: FlowDraft, moves: Record<string, string>) => void;
  onCancel?: () => void;
}

/** A stable machine key, so renaming a field later never orphans the values already saved. */
const newFieldKey = () => `f_${Math.random().toString(36).slice(2, 8)}`;

const field = "h-9 rounded-md border bg-background px-2 text-sm";

export function FlowEditor({ initial, itemCounts = {}, showTailor = false, saveLabel = "Save flow", busy, onSave, onCancel }: FlowEditorProps) {
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [stages, setStages] = useState<StageDraft[]>(initial.stages);
  const [fieldDefs, setFieldDefs] = useState<FieldDef[]>(initial.fieldDefs);
  const [openRules, setOpenRules] = useState<number | null>(null);
  const [removed, setRemoved] = useState<Removed[]>([]);
  const [moves, setMoves] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const patch = (i: number, p: Partial<StageDraft>) => setStages((s) => s.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const swap = (i: number, d: -1 | 1) =>
    setStages((s) => {
      const j = i + d;
      if (j < 0 || j >= s.length) return s;
      const c = [...s];
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    });
  const remove = (i: number) => {
    const st = stages[i];
    if (st.id && (itemCounts[st.id] ?? 0) > 0) setRemoved((r) => [...r, { id: st.id as string, name: st.name, count: itemCounts[st.id as string] }]);
    else if (st.id) setRemoved((r) => [...r, { id: st.id as string, name: st.name, count: 0 }]);
    setStages((s) => s.filter((_, j) => j !== i));
  };
  const add = () => setStages((s) => [...s, { name: "", color: STAGE_COLORS[s.length % STAGE_COLORS.length], isFinal: false, isPaid: false, countsAsLate: true, automations: NO_AUTOMATIONS }]);

  function submit() {
    if (!name.trim()) return setError("Give the flow a name");
    if (stages.length === 0) return setError("A flow needs at least one stage");
    if (stages.some((s) => !s.name.trim())) return setError("Every stage needs a name");
    const lower = stages.map((s) => s.name.trim().toLowerCase());
    if (new Set(lower).size !== lower.length) return setError("Two stages have the same name");
    const survivors = stages.filter((s) => s.id).map((s) => s.id as string);
    const finalMoves: Record<string, string> = {};
    for (const r of removed) {
      if (r.count === 0) continue;
      const target = moves[r.id] && survivors.includes(moves[r.id]) ? moves[r.id] : "";
      if (!target) return setError(`Choose where the ${r.count} order(s) in "${r.name}" should move`);
      finalMoves[r.id] = target;
    }
    const labels = fieldDefs.map((f) => f.label.trim().toLowerCase());
    if (fieldDefs.some((f) => !f.label.trim())) return setError("Every custom field needs a label");
    if (new Set(labels).size !== labels.length) return setError("Two custom fields have the same label");
    if (fieldDefs.some((f) => f.type === "dropdown" && f.options.length === 0)) return setError("Add choices to each dropdown field");
    setError(null);
    onSave(
      {
        name: name.trim(),
        description: description.trim(),
        stages: stages.map((s) => ({ ...s, name: s.name.trim() })),
        fieldDefs: fieldDefs.map((f) => ({ ...f, label: f.label.trim() })),
      },
      finalMoves
    );
  }

  const survivors = stages.filter((s) => s.id);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="font-medium">Flow name</span>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sales Orders" maxLength={80} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium">Description (optional)</span>
          <Input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} />
        </label>
      </div>

      <div className="space-y-2">
        <div className="flex items-baseline justify-between">
          <h3 className="text-sm font-semibold">Stages, in order</h3>
          <span className="text-xs text-muted-foreground">Final = work finished · Paid = money collected · Late = overdue alerts apply</span>
        </div>
        {stages.map((s, i) => (
          <div key={s.id ?? `new-${i}`} className="flex flex-wrap items-center gap-2 rounded-lg border p-2">
            <span className="w-5 text-center text-xs text-muted-foreground">{i + 1}</span>
            <input type="color" aria-label="Stage colour" value={s.color} onChange={(e) => patch(i, { color: e.target.value })} className="h-9 w-9 cursor-pointer rounded border bg-transparent p-0.5" />
            <Input value={s.name} onChange={(e) => patch(i, { name: e.target.value })} placeholder="Stage name" maxLength={60} className="min-w-40 flex-1" />
            <label className="flex items-center gap-1 text-xs">
              <input type="checkbox" checked={s.isFinal} onChange={(e) => patch(i, { isFinal: e.target.checked })} /> Final
            </label>
            <label className="flex items-center gap-1 text-xs">
              <input type="checkbox" checked={s.isPaid} onChange={(e) => patch(i, { isPaid: e.target.checked })} /> Paid
            </label>
            <label className="flex items-center gap-1 text-xs">
              <input type="checkbox" checked={s.countsAsLate} onChange={(e) => patch(i, { countsAsLate: e.target.checked })} /> Late
            </label>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Move up" disabled={i === 0} onClick={() => swap(i, -1)}>
              <ArrowUp className="size-4" />
            </Button>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Move down" disabled={i === stages.length - 1} onClick={() => swap(i, 1)}>
              <ArrowDown className="size-4" />
            </Button>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove stage" onClick={() => remove(i)}>
              <Trash2 className="size-4" />
            </Button>
            <Button type="button" variant="ghost" size="sm" className="ml-auto" onClick={() => setOpenRules(openRules === i ? null : i)}>
              {openRules === i ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />} Rules{hasRules(s.automations) ? " •" : ""}
            </Button>
            {openRules === i && <RulesPanel value={s.automations} fieldDefs={fieldDefs} showTailor={showTailor} onChange={(a) => patch(i, { automations: a })} />}
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={add}>
          <Plus className="size-4" /> Add stage
        </Button>
      </div>

      <div className="space-y-2">
        <div className="flex items-baseline justify-between">
          <h3 className="text-sm font-semibold">Custom fields</h3>
          <span className="text-xs text-muted-foreground">Extra details to capture on every order in this flow</span>
        </div>
        {fieldDefs.map((f, i) => (
          <div key={f.key + i} className="flex flex-wrap items-center gap-2 rounded-lg border p-2">
            <Input value={f.label} onChange={(e) => setFieldDefs((d) => d.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} placeholder="Field label, e.g. Delivery address" maxLength={60} className="min-w-48 flex-1" />
            <select className={field} value={f.type} onChange={(e) => setFieldDefs((d) => d.map((x, j) => (j === i ? { ...x, type: e.target.value as FieldType } : x)))}>
              {(Object.keys(FIELD_TYPE_LABELS) as FieldType[]).map((t) => (
                <option key={t} value={t}>{FIELD_TYPE_LABELS[t]}</option>
              ))}
            </select>
            {f.type === "dropdown" && (
              <Input value={f.options.join(", ")} onChange={(e) => setFieldDefs((d) => d.map((x, j) => (j === i ? { ...x, options: e.target.value.split(",").map((o) => o.trim()).filter(Boolean) } : x)))} placeholder="Choices, comma separated" className="min-w-48 flex-1" />
            )}
            <label className="flex items-center gap-1 text-xs">
              <input type="checkbox" checked={f.required} onChange={(e) => setFieldDefs((d) => d.map((x, j) => (j === i ? { ...x, required: e.target.checked } : x)))} /> Required
            </label>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove field" onClick={() => setFieldDefs((d) => d.filter((_, j) => j !== i))}>
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => setFieldDefs((d) => [...d, { key: newFieldKey(), label: "", type: "text", required: false, options: [] }])}>
          <Plus className="size-4" /> Add field
        </Button>
      </div>

      {removed.some((r) => r.count > 0) && (
        <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-amber-950/30">
          <p className="font-medium">Some removed stages still have orders. Where should they go?</p>
          {removed
            .filter((r) => r.count > 0)
            .map((r) => (
              <label key={r.id} className="flex flex-wrap items-center gap-2">
                <span>
                  {r.count} order(s) in “{r.name}” →
                </span>
                <select className={field} value={moves[r.id] ?? ""} onChange={(e) => setMoves((m) => ({ ...m, [r.id]: e.target.value }))}>
                  <option value="">Choose a stage…</option>
                  {survivors.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name || "(unnamed)"}
                    </option>
                  ))}
                </select>
              </label>
            ))}
        </div>
      )}

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Button type="button" onClick={submit} disabled={busy}>
          {busy ? "Saving…" : saveLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
}

function hasRules(a: StageAutomations): boolean {
  return a.requirePayment !== "none" || a.requiredFields.length > 0 || a.allowedRoles.length > 0 || !!a.defaultAssignee || a.dueInDays !== null || !!a.whatsappMessage;
}

function RulesPanel({ value, fieldDefs, showTailor, onChange }: { value: StageAutomations; fieldDefs: FieldDef[]; showTailor: boolean; onChange: (a: StageAutomations) => void }) {
  const set = (p: Partial<StageAutomations>) => onChange({ ...value, ...p });
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  return (
    <div className="mt-1 grid w-full gap-3 rounded-lg bg-muted/40 p-3 text-sm sm:grid-cols-2">
      <label className="space-y-1">
        <span className="font-medium">Before an order can enter this stage</span>
        <select className={field + " w-full"} value={value.requirePayment} onChange={(e) => set({ requirePayment: e.target.value as StageAutomations["requirePayment"] })}>
          <option value="none">No payment needed</option>
          <option value="advance">An advance must be paid</option>
          <option value="full">The full amount must be paid</option>
        </select>
      </label>
      <div className="space-y-1">
        <span className="font-medium">Who can move orders in</span>
        <div className="flex flex-wrap gap-2">
          {ROLE_CHOICES.filter((r) => r !== "tailor" || showTailor || value.allowedRoles.includes("tailor")).map((r) => (
            <label key={r} className="flex items-center gap-1 text-xs capitalize">
              <input type="checkbox" checked={value.allowedRoles.includes(r)} onChange={() => set({ allowedRoles: toggle(value.allowedRoles, r) })} /> {r}
            </label>
          ))}
          <span className="text-xs text-muted-foreground">(none ticked = anyone allowed to change stages)</span>
        </div>
      </div>
      {fieldDefs.some((f) => f.label.trim()) && (
        <div className="space-y-1 sm:col-span-2">
          <span className="font-medium">Fields that must be filled first</span>
          <div className="flex flex-wrap gap-3">
            {fieldDefs.filter((f) => f.label.trim() && f.key).map((f) => (
              <label key={f.key} className="flex items-center gap-1 text-xs">
                <input type="checkbox" checked={value.requiredFields.includes(f.key)} onChange={() => set({ requiredFields: toggle(value.requiredFields, f.key) })} /> {f.label}
              </label>
            ))}
          </div>
        </div>
      )}
      <label className="space-y-1">
        <span className="font-medium">Assign to (on entering)</span>
        <Input value={value.defaultAssignee} onChange={(e) => set({ defaultAssignee: e.target.value })} placeholder="Name, blank = leave as is" maxLength={120} />
      </label>
      <label className="space-y-1">
        <span className="font-medium">Due date: days after entering</span>
        <Input type="number" min={0} max={3650} value={value.dueInDays ?? ""} onChange={(e) => set({ dueInDays: e.target.value === "" ? null : Math.max(0, Math.floor(Number(e.target.value))) })} placeholder="Blank = leave as is" />
      </label>
      <label className="space-y-1 sm:col-span-2">
        <span className="font-medium">WhatsApp message to the customer (blank = off)</span>
        <textarea className="min-h-16 w-full rounded-md border bg-background p-2 text-sm" value={value.whatsappMessage} onChange={(e) => set({ whatsappMessage: e.target.value })} maxLength={1000} placeholder="Hi {customer}, your order {number} is now {stage}." />
        <span className="text-xs text-muted-foreground">Placeholders: {"{customer} {number} {title} {stage}"}. You get a button to open WhatsApp with this message after moving an order here.</span>
      </label>
    </div>
  );
}

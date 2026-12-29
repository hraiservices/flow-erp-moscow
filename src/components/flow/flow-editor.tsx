"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { STAGE_COLORS, type StageDraft } from "@/lib/flow-templates";

export interface FlowDraft {
  name: string;
  description: string;
  stages: StageDraft[];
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
  saveLabel?: string;
  busy?: boolean;
  onSave: (draft: FlowDraft, moves: Record<string, string>) => void;
  onCancel?: () => void;
}

const field = "h-9 rounded-md border bg-background px-2 text-sm";

export function FlowEditor({ initial, itemCounts = {}, saveLabel = "Save flow", busy, onSave, onCancel }: FlowEditorProps) {
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [stages, setStages] = useState<StageDraft[]>(initial.stages);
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
  const add = () => setStages((s) => [...s, { name: "", color: STAGE_COLORS[s.length % STAGE_COLORS.length], isFinal: false, isPaid: false, countsAsLate: true }]);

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
    setError(null);
    onSave({ name: name.trim(), description: description.trim(), stages: stages.map((s) => ({ ...s, name: s.name.trim() })) }, finalMoves);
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
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={add}>
          <Plus className="size-4" /> Add stage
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

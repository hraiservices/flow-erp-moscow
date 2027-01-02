"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FlowEditor, type FlowDraft } from "@/components/flow/flow-editor";
import { Input } from "@/components/ui/input";
import { CATEGORY_ORDER, FLOW_TEMPLATES, templateById, type FlowTemplate } from "@/lib/flow-templates";
import { flowApi } from "@/hooks/use-business-flows";
import { cn } from "@/lib/utils";

/** Every word typed must appear somewhere in the template's name, category, description, keywords or stage names. */
function matches(t: FlowTemplate, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const hay = `${t.name} ${t.category} ${t.description} ${t.keywords} ${t.stages.map((x) => x.name).join(" ")}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}

/** First-run setup (and "add another flow"): pick a starting point, then edit it freely. */
export function FlowSetupWizard({ firstTime, onDone, onCancel }: { firstTime?: boolean; onDone?: () => void; onCancel?: () => void }) {
  const qc = useQueryClient();
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("All");
  const [previewId, setPreviewId] = useState<string | null>(null);

  const real = useMemo(() => FLOW_TEMPLATES.filter((t) => t.id !== "blank"), []);
  const categories = useMemo(() => CATEGORY_ORDER.filter((c) => real.some((t) => t.category === c)), [real]);
  const visible = useMemo(() => real.filter((t) => (category === "All" || t.category === category) && matches(t, query)), [real, category, query]);
  const preview = previewId ? templateById(previewId) : null;

  async function save(draft: FlowDraft) {
    setBusy(true);
    try {
      await flowApi("/api/flows", "POST", { ...draft, template: templateId ?? "blank" });
      await qc.invalidateQueries({ queryKey: ["business-flows"] });
      toast.success(`“${draft.name}” is ready`);
      onDone?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the flow");
    } finally {
      setBusy(false);
    }
  }

  if (!templateId) {
    const menuItem = (label: string, count: number, active: boolean, onClick: () => void) => (
      <button key={label} type="button" onClick={onClick} className={cn("flex shrink-0 items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left text-sm transition", active ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-muted")}>
        <span>{label}</span>
        <span className="text-xs tabular-nums opacity-70">{count}</span>
      </button>
    );
    return (
      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">{firstTime ? "Set up your Business Flow" : "Add a flow"}</h2>
          <p className="text-sm text-muted-foreground">Pick the closest match. You can rename, reorder, add or remove any stage afterwards.</p>
        </div>
        <div className="flex flex-col gap-4 md:flex-row">
          <nav className="flex gap-1 overflow-x-auto md:w-52 md:shrink-0 md:flex-col md:overflow-visible" aria-label="Template categories">
            {menuItem("All", real.length, category === "All", () => setCategory("All"))}
            {categories.map((c) => menuItem(c, real.filter((t) => t.category === c).length, category === c, () => setCategory(c)))}
            <div className="my-1 hidden border-t md:block" />
            <button type="button" onClick={() => setTemplateId("blank")} className="flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm font-medium hover:bg-muted">
              <Plus className="size-4" /> Blank — build my own
            </button>
          </nav>
          <div className="min-w-0 flex-1 space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search templates — e.g. salon, repair, tailor, catering" className="h-10 pl-9" />
            </div>
            {preview && (
              <div className="rounded-xl border border-primary/40 bg-primary/5 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-medium">{preview.name}</div>
                    <div className="text-sm text-muted-foreground">{preview.description}</div>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setPreviewId(null)}>Close</Button>
                    <Button size="sm" onClick={() => setTemplateId(preview.id)}>Use this template</Button>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-1">
                  {preview.stages.map((st, i) => (
                    <span key={st.name} className="inline-flex items-center gap-1">
                      <span className="rounded-full px-2.5 py-0.5 text-xs text-white" style={{ background: st.color }}>{st.name}</span>
                      {i < preview.stages.length - 1 && <span className="text-muted-foreground">→</span>}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {visible.length === 0 ? (
              <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                No template matches “{query}”. Try another word, or start from <button type="button" className="text-primary underline" onClick={() => setTemplateId("blank")}>a blank flow</button>.
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {visible.map((t) => (
                  <button key={t.id} type="button" onClick={() => setPreviewId(t.id)} className={cn("rounded-xl border p-4 text-left transition hover:border-primary hover:bg-muted/50", previewId === t.id && "border-primary bg-primary/5")}>
                    <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{t.category}</div>
                    <div className="font-medium">{t.name}</div>
                    <div className="mt-0.5 text-sm text-muted-foreground">{t.description}</div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {t.stages.slice(0, 5).map((st) => (
                        <span key={st.name} className="rounded-full px-2 py-0.5 text-[11px] text-white" style={{ background: st.color }}>{st.name}</span>
                      ))}
                      {t.stages.length > 5 && <span className="px-1 text-[11px] text-muted-foreground">+{t.stages.length - 5}</span>}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        {onCancel && (
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    );
  }

  const t = templateById(templateId);
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => setTemplateId(null)} disabled={busy}>
          ← Templates
        </Button>
        <span className={cn("inline-flex items-center gap-1 text-sm text-muted-foreground")}>
          <Check className="size-4" /> Starting from {t.name}
        </span>
      </div>
      <FlowEditor showTailor={t.category === "Fashion / Tailoring"} initial={{ name: t.flowName, description: "", stages: t.stages, fieldDefs: [] }} saveLabel="Create flow" busy={busy} onSave={save} />
    </div>
  );
}

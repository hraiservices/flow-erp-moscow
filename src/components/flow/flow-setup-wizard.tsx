"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FlowEditor, type FlowDraft } from "@/components/flow/flow-editor";
import { FLOW_TEMPLATES, templateById } from "@/lib/flow-templates";
import { flowApi } from "@/hooks/use-business-flows";
import { cn } from "@/lib/utils";

/** First-run setup (and "add another flow"): pick a starting point, then edit it freely. */
export function FlowSetupWizard({ firstTime, onDone, onCancel }: { firstTime?: boolean; onDone?: () => void; onCancel?: () => void }) {
  const qc = useQueryClient();
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
    return (
      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">{firstTime ? "Set up your Business Flow" : "Add a flow"}</h2>
          <p className="text-sm text-muted-foreground">Pick the closest match. You can rename, reorder, add or remove any stage afterwards.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {FLOW_TEMPLATES.map((t) => (
            <button key={t.id} type="button" onClick={() => setTemplateId(t.id)} className="rounded-xl border p-4 text-left transition hover:border-primary hover:bg-muted/50">
              <div className="font-medium">{t.name}</div>
              <div className="mt-0.5 text-sm text-muted-foreground">{t.description}</div>
              <div className="mt-2 flex flex-wrap gap-1">
                {t.stages.map((s) => (
                  <span key={s.name} className="rounded-full px-2 py-0.5 text-[11px] text-white" style={{ background: s.color }}>
                    {s.name}
                  </span>
                ))}
              </div>
            </button>
          ))}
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
      <FlowEditor initial={{ name: t.flowName, description: "", stages: t.stages, fieldDefs: [] }} saveLabel="Create flow" busy={busy} onSave={save} />
    </div>
  );
}

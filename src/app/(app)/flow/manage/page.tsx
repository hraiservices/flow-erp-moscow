"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronLeft, Trash2 } from "lucide-react";
import { useBusinessFlows, useFlowItems, flowApi } from "@/hooks/use-business-flows";
import { useCurrentUser } from "@/hooks/use-current-user";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { FlowEditor, type FlowDraft } from "@/components/flow/flow-editor";
import { templateById } from "@/lib/flow-templates";
import { FlowSetupWizard } from "@/components/flow/flow-setup-wizard";
import type { BusinessFlow } from "@/lib/flow-types";

export default function ManageFlowsPage() {
  const qc = useQueryClient();
  const { data: flows, isLoading } = useBusinessFlows();
  const { data: items } = useFlowItems();
  const { data: user } = useCurrentUser();
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);

  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const i of items ?? []) m[i.stageId] = (m[i.stageId] ?? 0) + 1;
    return m;
  }, [items]);

  if (isLoading || !user) return <div className="p-4 sm:p-6"><Skeleton className="h-64 w-full" /></div>;
  if (user.role !== "admin") return <div className="p-4 sm:p-6"><EmptyState title="Owner only" description="Only the account owner can change flows and stages." /></div>;

  async function save(flow: BusinessFlow, draft: FlowDraft, moves: Record<string, string>) {
    setBusy(true);
    try {
      await flowApi(`/api/flows/${flow.id}`, "PATCH", { ...draft, template: flow.template, moves });
      await Promise.all([qc.invalidateQueries({ queryKey: ["business-flows"] }), qc.invalidateQueries({ queryKey: ["flow-items"] })]);
      toast.success("Flow saved");
      setOpenId(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  async function del(flow: BusinessFlow) {
    if (!window.confirm(`Delete the flow “${flow.name}”? This cannot be undone.`)) return;
    try {
      await flowApi(`/api/flows/${flow.id}`, "DELETE");
      await qc.invalidateQueries({ queryKey: ["business-flows"] });
      toast.success("Flow deleted");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete");
    }
  }

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Manage flows"
        description="Rename, reorder, add or remove stages. Orders stay where they are unless you remove their stage."
        actions={
          <div className="flex gap-2">
            <Button variant="outline" nativeButton={false} render={<Link href="/flow" />}><ChevronLeft className="size-4" /> Back to board</Button>
            <Button onClick={() => setAdding(true)}>Add a flow</Button>
          </div>
        }
      />

      {adding && (
        <div className="rounded-xl border p-4">
          <FlowSetupWizard onDone={() => setAdding(false)} onCancel={() => setAdding(false)} />
        </div>
      )}

      {(flows ?? []).map((flow) => {
        const total = flow.stages.reduce((n, s) => n + (counts[s.id] ?? 0), 0);
        const open = openId === flow.id;
        return (
          <section key={flow.id} className="space-y-3 rounded-xl border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-semibold">{flow.name}</h2>
                <p className="text-xs text-muted-foreground">{flow.stages.length} stages · {total} order(s)</p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setOpenId(open ? null : flow.id)}>{open ? "Close" : "Edit stages"}</Button>
                <Button size="sm" variant="ghost" aria-label={`Delete ${flow.name}`} onClick={() => del(flow)}><Trash2 className="size-4" /></Button>
              </div>
            </div>
            {!open && (
              <div className="flex flex-wrap gap-1">
                {flow.stages.map((s) => (
                  <span key={s.id} className="rounded-full px-2 py-0.5 text-[11px] text-white" style={{ background: s.color }}>{s.name}</span>
                ))}
              </div>
            )}
            {open && (
              <FlowEditor
                showTailor={templateById(flow.template).category === "Fashion / Tailoring"}
                initial={{ name: flow.name, description: flow.description, fieldDefs: flow.fieldDefs, stages: flow.stages.map((s) => ({ id: s.id, name: s.name, color: s.color, isFinal: s.isFinal, isPaid: s.isPaid, countsAsLate: s.countsAsLate, automations: s.automations })) }}
                itemCounts={counts}
                busy={busy}
                onSave={(d, m) => save(flow, d, m)}
                onCancel={() => setOpenId(null)}
              />
            )}
          </section>
        );
      })}
    </div>
  );
}

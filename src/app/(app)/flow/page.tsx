"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Settings2 } from "lucide-react";
import { useBusinessFlows, useFlowItems, flowApi } from "@/hooks/use-business-flows";
import { useCurrentUser } from "@/hooks/use-current-user";
import { PageHeader } from "@/components/ui/page-header";
import { NewButton } from "@/components/ui/new-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { FlowSetupWizard } from "@/components/flow/flow-setup-wizard";
import type { BusinessFlow, FlowItem } from "@/lib/flow-types";
import type { FieldDef } from "@/lib/flow-automations";

const today = () => new Date().toISOString().slice(0, 10);

export default function BusinessFlowPage() {
  const qc = useQueryClient();
  const { data: flows, isLoading } = useBusinessFlows();
  const { data: items } = useFlowItems();
  const { data: user } = useCurrentUser();
  const isOwner = user?.role === "admin";
  const [activeId, setActiveId] = useState<string | null>(null);
  // "/flow?customer=<mobile>" (from a customer page) opens the new-item form for that customer.
  const [adding, setAdding] = useState(() => typeof window !== "undefined" && !!new URLSearchParams(window.location.search).get("customer"));

  const flow: BusinessFlow | undefined = flows?.find((f) => f.id === activeId) ?? flows?.[0];
  const flowItems = useMemo(() => (items ?? []).filter((i) => i.flowId === flow?.id), [items, flow?.id]);

  if (isLoading) return <div className="space-y-3 p-4 sm:p-6"><Skeleton className="h-10 w-64" /><Skeleton className="h-64 w-full" /></div>;

  if (!flows || flows.length === 0) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-4 sm:p-6">
        {isOwner ? (
          <FlowSetupWizard firstTime onDone={() => qc.invalidateQueries({ queryKey: ["business-flows"] })} />
        ) : (
          <EmptyState title="Business Flow isn’t set up yet" description="Ask the account owner to choose the stages that match your business." />
        )}
      </div>
    );
  }

  async function move(item: FlowItem, stageId: string) {
    try {
      const r = await flowApi<{ whatsappUrl?: string | null }>(`/api/flow-items/${item.id}/stage`, "POST", { stageId });
      await qc.invalidateQueries({ queryKey: ["flow-items"] });
      if (r.whatsappUrl) {
        const url = r.whatsappUrl;
        toast.success(`${item.number} moved`, { description: "This stage has a message for the customer.", action: { label: "Open WhatsApp", onClick: () => window.open(url, "_blank", "noopener") } });
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not move the order");
    }
  }

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Business Flow"
        description={`${flowItems.length} order${flowItems.length === 1 ? "" : "s"} in ${flow?.name ?? "this flow"}`}
        actions={
          <div className="flex gap-2">
            {isOwner && (
              <Button variant="outline" nativeButton={false} render={<Link href="/flow/manage" />}>
                <Settings2 className="size-4" /> Manage flows
              </Button>
            )}
            <NewButton onClick={() => setAdding(true)} ariaLabel="New order" />
          </div>
        }
      />

      {flows.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {flows.map((f) => (
            <Button key={f.id} size="sm" variant={f.id === flow?.id ? "default" : "outline"} onClick={() => setActiveId(f.id)}>
              {f.name}
            </Button>
          ))}
        </div>
      )}

      {adding && flow && <NewItemForm flow={flow} onClose={() => setAdding(false)} />}

      {flow && (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {flow.stages.map((stage) => {
            const col = flowItems.filter((i) => i.stageId === stage.id);
            return (
              <section key={stage.id} className="w-72 shrink-0 rounded-xl border bg-muted/30">
                <header className="flex items-center justify-between rounded-t-xl px-3 py-2 text-sm font-semibold text-white" style={{ background: stage.color }}>
                  <span className="truncate">{stage.name}</span>
                  <span className="rounded-full bg-white/25 px-2 text-xs">{col.length}</span>
                </header>
                <div className="space-y-2 p-2">
                  {col.length === 0 && <p className="px-1 py-4 text-center text-xs text-muted-foreground">Nothing here</p>}
                  {col.map((item) => {
                    const late = !!item.dueDate && item.dueDate < today() && stage.countsAsLate && !stage.isFinal;
                    return (
                      <article key={item.id} className="space-y-1.5 rounded-lg border bg-background p-2.5 text-sm shadow-sm">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-medium">{item.title}</span>
                          <span className="text-[11px] text-muted-foreground">{item.number}</span>
                        </div>
                        {item.customerName && <div className="text-xs text-muted-foreground">{item.customerName}{item.customerMobile ? ` · ${item.customerMobile}` : ""}</div>}
                        <div className="flex items-center justify-between text-xs">
                          <span>{item.amount.toLocaleString()} total{item.advance > 0 ? ` · ${item.advance.toLocaleString()} paid` : ""}</span>
                          {item.dueDate && <span className={late ? "font-semibold text-destructive" : "text-muted-foreground"}>{late ? "Late · " : "Due "}{item.dueDate}</span>}
                        </div>
                        <ItemExtras item={item} defs={flow.fieldDefs} canPay={!!user?.perms.managePayments} canEdit={!!user?.perms.editOrder} />
                        <select
                          aria-label={`Move ${item.number} to stage`}
                          value={item.stageId}
                          onChange={(e) => move(item, e.target.value)}
                          className="h-8 w-full rounded-md border bg-background px-1.5 text-xs"
                        >
                          {flow.stages.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function NewItemForm({ flow, onClose }: { flow: BusinessFlow; onClose: () => void }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ title: "", customerName: "", customerMobile: typeof window === "undefined" ? "" : (new URLSearchParams(window.location.search).get("customer") ?? ""), amount: "", advance: "", dueDate: "", notes: "" });
  const [custom, setCustom] = useState<Record<string, unknown>>({});
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await flowApi<{ number: string }>("/api/flow-items", "POST", {
        flowId: flow.id,
        title: f.title,
        customerName: f.customerName,
        customerMobile: f.customerMobile,
        amount: Number(f.amount) || 0,
        advance: Number(f.advance) || 0,
        dueDate: f.dueDate || null,
        notes: f.notes,
        fields: custom,
      });
      await qc.invalidateQueries({ queryKey: ["flow-items"] });
      toast.success(`Created ${r.number}`);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create the order");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-xl border p-4 sm:grid-cols-3">
      <label className="space-y-1 text-sm sm:col-span-3"><span className="font-medium">What is this order for?</span><Input value={f.title} onChange={set("title")} required maxLength={200} /></label>
      <label className="space-y-1 text-sm"><span className="font-medium">Customer</span><Input value={f.customerName} onChange={set("customerName")} /></label>
      <label className="space-y-1 text-sm"><span className="font-medium">Mobile</span><Input value={f.customerMobile} onChange={set("customerMobile")} inputMode="tel" /></label>
      <label className="space-y-1 text-sm"><span className="font-medium">Due date</span><Input type="date" value={f.dueDate} onChange={set("dueDate")} /></label>
      <label className="space-y-1 text-sm"><span className="font-medium">Amount</span><Input type="number" min="0" step="0.01" value={f.amount} onChange={set("amount")} /></label>
      <label className="space-y-1 text-sm"><span className="font-medium">Advance paid</span><Input type="number" min="0" step="0.01" value={f.advance} onChange={set("advance")} /></label>
      <label className="space-y-1 text-sm"><span className="font-medium">Notes</span><Input value={f.notes} onChange={set("notes")} /></label>
      {flow.fieldDefs.map((d) => (
        <label key={d.key} className="space-y-1 text-sm">
          <span className="font-medium">{d.label}{d.required ? " *" : ""}</span>
          <FieldInput def={d} value={custom[d.key]} onChange={(v) => setCustom((p) => ({ ...p, [d.key]: v }))} />
        </label>
      ))}
      <div className="flex gap-2 sm:col-span-3">
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : `Add to ${flow.name}`}</Button>
        <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
      </div>
    </form>
  );
}

function FieldInput({ def, value, onChange }: { def: FieldDef; value: unknown; onChange: (v: unknown) => void }) {
  const str = value === undefined || value === null ? "" : String(value);
  if (def.type === "dropdown")
    return (
      <select className="h-11 w-full rounded-md border bg-background px-2 text-sm sm:h-8" value={str} onChange={(e) => onChange(e.target.value)}>
        <option value="">—</option>
        {def.options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    );
  if (def.type === "yesno")
    return (
      <select className="h-11 w-full rounded-md border bg-background px-2 text-sm sm:h-8" value={str} onChange={(e) => onChange(e.target.value === "" ? "" : e.target.value === "yes")}>
        <option value="">—</option>
        <option value="yes">Yes</option>
        <option value="no">No</option>
      </select>
    );
  return <Input type={def.type === "number" ? "number" : def.type === "date" ? "date" : "text"} value={str} onChange={(e) => onChange(e.target.value)} />;
}

const showValue = (d: FieldDef, v: unknown) => (d.type === "yesno" ? (v === true || v === "yes" ? "Yes" : "No") : String(v));

/** Custom-field values (editable) and "add payment" on a board card. */
function ItemExtras({ item, defs, canPay, canEdit }: { item: FlowItem; defs: FieldDef[]; canPay: boolean; canEdit: boolean }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, unknown>>(item.fields);
  const filled = defs.filter((d) => item.fields[d.key] !== undefined && item.fields[d.key] !== "");
  const due = item.amount - item.advance;

  async function patch(body: unknown, ok: string) {
    try {
      await flowApi(`/api/flow-items/${item.id}`, "PATCH", body);
      await qc.invalidateQueries({ queryKey: ["flow-items"] });
      toast.success(ok);
      setEditing(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    }
  }

  return (
    <div className="space-y-1.5">
      {!editing && filled.map((d) => (
        <div key={d.key} className="flex justify-between gap-2 text-xs"><span className="text-muted-foreground">{d.label}</span><span className="text-right">{showValue(d, item.fields[d.key])}</span></div>
      ))}
      {editing && (
        <div className="space-y-1.5">
          {defs.map((d) => (
            <label key={d.key} className="block space-y-0.5 text-xs"><span className="text-muted-foreground">{d.label}</span><FieldInput def={d} value={draft[d.key]} onChange={(v) => setDraft((p) => ({ ...p, [d.key]: v }))} /></label>
          ))}
          <div className="flex gap-1.5">
            <Button size="xs" onClick={() => patch({ fields: draft }, "Details saved")}>Save</Button>
            <Button size="xs" variant="outline" onClick={() => { setDraft(item.fields); setEditing(false); }}>Cancel</Button>
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        {canEdit && defs.length > 0 && !editing && <Button size="xs" variant="outline" onClick={() => { setDraft(item.fields); setEditing(true); }}>Details</Button>}
        {canPay && due > 0.001 && (
          <Button size="xs" variant="outline" onClick={() => {
            const v = Number(window.prompt(`Amount received (up to ${due.toLocaleString()})`, String(due)));
            if (v > 0) patch({ addPayment: v }, "Payment recorded");
          }}>Add payment</Button>
        )}
      </div>
    </div>
  );
}

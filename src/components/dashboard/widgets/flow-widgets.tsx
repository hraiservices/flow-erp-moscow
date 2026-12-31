"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Inbox, Wallet } from "lucide-react";
import { useBusinessFlows, useFlowItems } from "@/hooks/use-business-flows";
import type { BusinessFlow, FlowItem, FlowStage } from "@/lib/flow-types";
import { inr } from "@/lib/format";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";

/** Dashboard cards built on Business Flow items — they work for any business, using each flow's own stage names. */

function useFlowData() {
  const flows = useBusinessFlows();
  const items = useFlowItems();
  const stageById = useMemo(() => {
    const m = new Map<string, { stage: FlowStage; flow: BusinessFlow }>();
    for (const f of flows.data ?? []) for (const s of f.stages) m.set(s.id, { stage: s, flow: f });
    return m;
  }, [flows.data]);
  return { flows: flows.data ?? [], items: items.data ?? [], stageById, isLoading: flows.isLoading || items.isLoading };
}

const today = () => new Date().toISOString().slice(0, 10);
const isOpen = (i: FlowItem, stageById: ReturnType<typeof useFlowData>["stageById"]) => !stageById.get(i.stageId)?.stage.isFinal;
const isLate = (i: FlowItem, stageById: ReturnType<typeof useFlowData>["stageById"]) => {
  const s = stageById.get(i.stageId)?.stage;
  return !!i.dueDate && !!s && s.countsAsLate && !s.isFinal && i.dueDate < today();
};
const balance = (i: FlowItem) => Math.max(0, i.amount - i.advance);

function Card({ title, href, children }: { title: string; href: string; children: React.ReactNode }) {
  return (
    <section className="flex h-full flex-col rounded-xl border bg-card">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-3">
        <h2 className="truncate text-sm font-semibold">{title}</h2>
        <Link href={href} className="shrink-0 text-xs text-muted-foreground hover:text-foreground">
          View all
        </Link>
      </div>
      {children}
    </section>
  );
}

function ItemList({ rows, empty, detail }: { rows: FlowItem[]; empty: string; detail: (i: FlowItem) => string }) {
  const { stageById } = useFlowData();
  if (rows.length === 0) return <EmptyState icon={Inbox} title={empty} className="border-0 flex-1" />;
  return (
    <ul className="flex-1 divide-y overflow-y-auto">
      {rows.map((i) => {
        const s = stageById.get(i.stageId)?.stage;
        return (
          <li key={i.id}>
            <Link href="/flow" className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{i.title || i.customerName || i.number}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {i.number} · {detail(i)}
                </p>
              </div>
              {s && (
                <span className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium text-white" style={{ backgroundColor: s.color }}>
                  {s.name}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function FlowPipelineWidget() {
  const { flows, items, isLoading } = useFlowData();
  if (isLoading) return <Skeleton className="h-80 w-full" />;
  if (flows.length === 0) return <Card title="Business Flow" href="/flow"><EmptyState icon={Inbox} title="No flow set up yet" className="border-0 flex-1" /></Card>;
  return (
    <section className="space-y-4 rounded-xl border bg-card p-5">
      <h2 className="text-sm font-semibold">Pipeline</h2>
      {flows.map((f) => {
        const mine = items.filter((i) => i.flowId === f.id);
        return (
          <div key={f.id} className="space-y-2">
            {flows.length > 1 && <p className="text-xs font-medium text-muted-foreground">{f.name}</p>}
            {f.stages.map((s) => {
              const count = mine.filter((i) => i.stageId === s.id).length;
              const pct = mine.length ? Math.round((count / mine.length) * 100) : 0;
              return (
                <Link key={s.id} href="/flow" className="flex items-center gap-2.5 rounded-lg p-1 text-sm transition-colors hover:bg-muted/50">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                  <span className="w-24 shrink-0 truncate text-[13px]">{s.name}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: s.color }} />
                  </div>
                  <span className="w-6 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{count}</span>
                </Link>
              );
            })}
          </div>
        );
      })}
    </section>
  );
}

export function FlowRecentWidget() {
  const { items, isLoading } = useFlowData();
  if (isLoading) return <Skeleton className="h-64 w-full" />;
  return (
    <Card title="Recent items" href="/flow">
      <ItemList rows={items.slice(0, 8)} empty="Nothing here yet" detail={(i) => inr(i.amount)} />
    </Card>
  );
}

export function FlowOverdueWidget() {
  const { items, stageById, isLoading } = useFlowData();
  if (isLoading) return <Skeleton className="h-64 w-full" />;
  const rows = items.filter((i) => isLate(i, stageById)).sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? "")).slice(0, 8);
  return (
    <Card title="Overdue" href="/flow">
      <ItemList rows={rows} empty="Nothing is overdue" detail={(i) => `due ${i.dueDate}`} />
    </Card>
  );
}

export function FlowPendingPaymentsWidget() {
  const { items, isLoading } = useFlowData();
  if (isLoading) return <Skeleton className="h-64 w-full" />;
  const rows = items.filter((i) => balance(i) > 0).sort((a, b) => balance(b) - balance(a)).slice(0, 8);
  return (
    <Card title="Pending payments" href="/flow">
      <ItemList rows={rows} empty="No balances due" detail={(i) => `${inr(balance(i))} due`} />
    </Card>
  );
}

export function FlowNeedsAttentionWidget() {
  const { items, stageById, isLoading } = useFlowData();
  if (isLoading) return <Skeleton className="h-64 w-full" />;
  const rows = items.filter((i) => isOpen(i, stageById) && (isLate(i, stageById) || i.dueDate === today())).slice(0, 8);
  return (
    <Card title="Needs attention" href="/flow">
      <ItemList rows={rows} empty="All on track" detail={(i) => (i.dueDate && i.dueDate < today() ? `late since ${i.dueDate}` : "due today")} />
    </Card>
  );
}

export function FlowDuesWidget() {
  const { items, isLoading } = useFlowData();
  if (isLoading) return <Skeleton className="h-24 w-full" />;
  const billed = items.reduce((t, i) => t + i.amount, 0);
  const due = items.reduce((t, i) => t + balance(i), 0);
  return (
    <StatCard
      label="Business Flow dues"
      value={inr(due)}
      icon={Wallet}
      tone={due > 0 ? "warning" : "default"}
      href="/flow"
      progress={billed > 0 ? { percent: ((billed - due) / billed) * 100, caption: `Collected of ${inr(billed)} billed` } : undefined}
    />
  );
}

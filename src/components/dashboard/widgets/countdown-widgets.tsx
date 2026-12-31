"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlarmClock, Wallet } from "lucide-react";
import { WalletDuotoneIcon } from "@/components/icons/duotone-icons";
import { useBusinessFlows, useFlowItems } from "@/hooks/use-business-flows";
import type { FlowItem } from "@/lib/flow-types";
import { inr } from "@/lib/format";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

type Row = { order: FlowItem; target: number };

/** One row per distinct customer (by mobile) — keeps the "next 10" list from being crowded out by
 *  a single repeat customer. Each customer's most urgent (soonest or most overdue) item represents them.
 *  A due date counts as the end of that day. */
function topCustomersByDeadline(items: FlowItem[], predicate: (o: FlowItem) => boolean, limit: number): Row[] {
  const byCustomer = new Map<string, Row>();
  for (const o of items) {
    if (!o.dueDate || !predicate(o)) continue;
    const key = o.customerMobile || o.id;
    const target = new Date(`${o.dueDate}T23:59:59`).getTime();
    const existing = byCustomer.get(key);
    if (!existing || target < existing.target) byCustomer.set(key, { order: o, target });
  }
  return [...byCustomer.values()].sort((a, b) => a.target - b.target).slice(0, limit);
}

function useOpenItems() {
  const flows = useBusinessFlows();
  const items = useFlowItems();
  const finalStages = useMemo(() => new Set((flows.data ?? []).flatMap((f) => f.stages.filter((s) => s.isFinal).map((s) => s.id))), [flows.data]);
  return { items: items.data ?? [], finalStages, isLoading: flows.isLoading || items.isLoading };
}

function formatCountdown(ms: number): { prefix: string; seconds: string; overdue: boolean } {
  const overdue = ms < 0;
  const abs = Math.abs(ms);
  const days = Math.floor(abs / 86_400_000);
  const hours = Math.floor((abs % 86_400_000) / 3_600_000);
  const minutes = Math.floor((abs % 3_600_000) / 60_000);
  const secs = Math.floor((abs % 60_000) / 1_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const dayPart = days === 1 ? "1 Day" : `${days} Days`;
  return {
    prefix: `${dayPart} ${pad(hours)}:${pad(minutes)}:`,
    seconds: pad(secs),
    overdue,
  };
}

function useTicker() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function CountdownRow({ order, target, now, amount }: { order: FlowItem; target: number; now: number; amount?: number }) {
  const { prefix, seconds, overdue } = formatCountdown(target - now);
  return (
    <li>
      <Link href="/flow" className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{order.title || order.customerName || order.number}</p>
          <p className="truncate text-xs text-muted-foreground">
            {order.number}
            {amount !== undefined && <> · {inr(amount)}</>}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-mono text-sm tabular-nums text-red-600 dark:text-red-400">
            {overdue && "−"}
            {prefix}
            <span className="text-green-600 dark:text-green-400">{seconds}</span>
          </p>
          <p className="text-[10px] font-medium uppercase tracking-wide text-red-600/70 dark:text-red-400/70">
            {overdue ? "overdue" : "remaining"}
          </p>
        </div>
      </Link>
    </li>
  );
}

/** Next 10 customers by soonest (or most overdue) due date, among items not yet in a final stage. */
export function UpcomingDeliveriesWidget() {
  const { items, finalStages, isLoading } = useOpenItems();
  const now = useTicker();

  const rows = useMemo(() => topCustomersByDeadline(items, (o) => !finalStages.has(o.stageId), 10), [items, finalStages]);

  if (isLoading) return <Skeleton className="h-64 w-full" />;

  return (
    <section className="flex h-full flex-col rounded-xl border bg-card">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <AlarmClock className="size-4 shrink-0 text-muted-foreground" />
          <h2 className="truncate text-sm font-semibold">Due Date Countdown</h2>
          {rows.length > 0 && (
            <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-700 dark:bg-red-950 dark:text-red-300">
              {rows.length}
            </span>
          )}
        </div>
        <Link href="/flow" className="shrink-0 text-xs text-muted-foreground hover:text-foreground">
          Open board
        </Link>
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={AlarmClock} title="Nothing due" description="No open items with a due date." className="border-0 flex-1" />
      ) : (
        <ul className="flex-1 divide-y overflow-y-auto">
          {rows.map(({ order, target }) => (
            <CountdownRow key={order.id} order={order} target={target} now={now} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** Next 10 customers by soonest (or most overdue) payment deadline, among orders that still
 * carry a balance — reuses the same delivery-date deadline the rest of the app treats as the
 * payment-pressure reference point (see dueBadge() / DueBadge), scoped to unpaid orders only. */
export function UpcomingPaymentsWidget() {
  const { items, isLoading } = useOpenItems();
  const now = useTicker();

  const rows = useMemo(() => topCustomersByDeadline(items, (o) => o.amount - o.advance > 0, 10), [items]);

  if (isLoading) return <Skeleton className="h-64 w-full" />;

  return (
    <section className="flex h-full flex-col rounded-xl border bg-card">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <Wallet className="size-4 shrink-0 text-muted-foreground" />
          <h2 className="truncate text-sm font-semibold">Payment Countdown</h2>
          {rows.length > 0 && (
            <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-700 dark:bg-red-950 dark:text-red-300">
              {rows.length}
            </span>
          )}
        </div>
        <Link href="/reports/aging" className="shrink-0 text-xs text-muted-foreground hover:text-foreground">
          View aging
        </Link>
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={WalletDuotoneIcon} title="All payments collected" description="No outstanding balances." className="border-0 flex-1" />
      ) : (
        <ul className="flex-1 divide-y overflow-y-auto">
          {rows.map(({ order, target }) => (
            <CountdownRow key={order.id} order={order} target={target} now={now} amount={order.amount - order.advance} />
          ))}
        </ul>
      )}
    </section>
  );
}

"use client";

import { useMemo } from "react";
import { useBusinessFlows, useFlowItems } from "@/hooks/use-business-flows";

export interface MonthStat {
  month: string;
  label: string;
  billed: number;
  collected: number;
  pending: number;
  count: number;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function last6Months(): { month: string; label: string }[] {
  const now = new Date();
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return { month, label: `${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}` };
  });
}

/** Money figures for the dashboard cards, computed from Business Flow items so every card agrees. */
export function useDashboardStats() {
  const flows = useBusinessFlows();
  const items = useFlowItems();
  const isLoading = flows.isLoading || items.isLoading;

  const stats = useMemo(() => {
    if (!items.data || !flows.data) return null;
    const stageById = new Map(flows.data.flatMap((f) => f.stages.map((s) => [s.id, s] as const)));
    const today = new Date().toISOString().slice(0, 10);
    const all = items.data;

    const collected = (i: (typeof all)[number]) => Math.max(0, Math.min(i.advance, i.amount));
    const balance = (i: (typeof all)[number]) => Math.max(0, i.amount - i.advance);
    const totalRev = all.reduce((t, i) => t + i.amount, 0);
    const totalCollected = all.reduce((t, i) => t + collected(i), 0);

    let overdueBalance = 0;
    let currentBalance = 0;
    for (const i of all) {
      const b = balance(i);
      if (b <= 0) continue;
      const late = !!i.dueDate && i.dueDate < today && !stageById.get(i.stageId)?.isFinal;
      if (late) overdueBalance += b;
      else currentBalance += b;
    }

    const monthly: MonthStat[] = last6Months().map(({ month, label }) => {
      const mo = all.filter((i) => i.createdAt?.startsWith(month));
      return {
        month,
        label,
        billed: mo.reduce((t, i) => t + i.amount, 0),
        collected: mo.reduce((t, i) => t + collected(i), 0),
        pending: mo.reduce((t, i) => t + balance(i), 0),
        count: mo.length,
      };
    });

    return { totalRev, totalCollected, totalUnpaid: totalRev - totalCollected, totalPending: overdueBalance + currentBalance, overdueBalance, currentBalance, monthly };
  }, [items.data, flows.data]);

  return { items: items.data ?? [], stats, isLoading };
}

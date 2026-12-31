import { addDaysIso } from "@/lib/work-tasks";

/** Due-date risk for open Business Flow items — plain rules, no AI. "late" = past the due date, "tight" = due today or tomorrow. */

export interface RiskOrder {
  id: string;
  name: string;
  /** The item's current stage name. */
  status: string;
  delivery_date: string;
  /** False once the item has reached a final stage — finished items are never at risk. */
  open: boolean;
}

export interface OrderRisk {
  id: string;
  name: string;
  status: string;
  deliveryDate: string;
  daysLeft: number;
  needed: number;
  level: "late" | "tight";
}

const dayDiff = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** Open items already past their due date ("late"), or due within a day ("tight"). */
export function orderRisks(orders: RiskOrder[], today: string, horizonDays = 1): OrderRisk[] {
  const out: OrderRisk[] = [];
  for (const o of orders) {
    if (!o.open || !o.delivery_date) continue;
    const daysLeft = dayDiff(today, o.delivery_date);
    if (daysLeft > horizonDays) continue;
    const base = { id: o.id, name: o.name, status: o.status, deliveryDate: o.delivery_date, daysLeft, needed: 1 };
    out.push({ ...base, level: daysLeft < 0 ? "late" : "tight" });
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft);
}

export const earliestFinish = (today: string, daysNeeded: number) => addDaysIso(today, daysNeeded);

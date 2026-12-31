"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { hapticSuccess, hapticError } from "@/lib/haptics";
import { rethrowFriendly } from "@/lib/error-message";

async function patchJson<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch (e) {
    rethrowFriendly(e);
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

interface PaymentInput {
  orderId: string;
  amount: number;
  payMethod: string;
  note?: string;
  usePoints?: boolean;
  expectedAdvance?: number;
  /** IST calendar date ("YYYY-MM-DD") the cash was actually collected on. Absent = now. */
  date?: string;
  accountId?: string;
  reference?: string;
  /** A manual write-off applied alongside the cash amount — not real money, settles balance
   *  the same way. See /api/orders/[id]/payment/route.ts. */
  discount?: number;
}

export function useRecordPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, amount, payMethod, note, date }: PaymentInput) => patchJson<{ ok: true }>(`/api/flow-items/${encodeURIComponent(orderId)}`, { addPayment: amount, payMethod, note, date }),
    onError: () => hapticError(),
    onSuccess: (_data, vars) => {
      hapticSuccess();
      qc.invalidateQueries({ queryKey: ["flow-items"] });
      
      // Was missing — the order detail page's Payments section reads this exact key, so a
      // newly-collected payment never appeared there until a full page reload re-fetched
      // everything from scratch.
      qc.invalidateQueries({ queryKey: ["order-payments", vars.orderId] });
      qc.invalidateQueries({ queryKey: ["order-payments", "all"] });
      // Loyalty points may have been redeemed or earned — invalidate customer cache so
      // the next payment modal shows the correct available points.
      qc.invalidateQueries({ queryKey: ["customers"] });
      qc.invalidateQueries({ queryKey: ["customer-by-mobile"] });
    },
  });
}

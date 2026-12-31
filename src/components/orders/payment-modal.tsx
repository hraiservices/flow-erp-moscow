"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Wallet } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { NumberInput } from "@/components/ui/number-input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { PaidAmount, BalanceDue } from "@/components/ui/money-text";
import { useSyncFromSource } from "@/hooks/use-synced-state";
import { useRecordPayment } from "@/hooks/use-order-mutations";
import { istDateString } from "@/lib/ist-date";
import { inr } from "@/lib/format";
import type { Order } from "@/lib/types";

/** PaymentModal(), Stitching_Manager_Pro_v16.html ~line 4146. */
export function PaymentModal({ order, open, onOpenChange }: { order: Order; open: boolean; onOpenChange: (open: boolean) => void }) {
  const recordPayment = useRecordPayment();

  const [amount, setAmount] = useState(order.balance);
  const [payMethod, setPayMethod] = useState("Cash");
  const [date, setDate] = useState(istDateString());
  const [note, setNote] = useState("");

  const effectiveBalance = order.balance;

  // Sync amount to effectiveBalance only on initial open or when order.balance changes from
  // an external source (another device). The loyalty-points toggle also changes effectiveBalance,
  // but resetting the user's typed amount there is surprising — so track whether the user has
  // manually edited it and preserve that edit across toggle changes.
  const [amountEdited, setAmountEdited] = useState(false);
  useSyncFromSource(amountEdited ? null : effectiveBalance, (bal) => {
    if (bal != null) setAmount(bal);
  });
  // Intentionally only runs on order.balance changes, not on effectiveBalance (which includes ptDiscount).
  useSyncFromSource(order.balance, () => {
    // Reset the "edited" flag whenever the modal is reopened (order.balance changes).
    setAmountEdited(false);
    setAmount(effectiveBalance);
  });

  async function save() {
    try {
      await recordPayment.mutateAsync({ orderId: order.id, amount, payMethod, note, date });
      toast.success(amount >= order.balance ? "Payment complete" : "Payment recorded");
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to record payment");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wallet className="size-4 text-muted-foreground" /> Collect payment
          </DialogTitle>
        </DialogHeader>

        <div className="rounded-xl border bg-card overflow-hidden">
          <div className="grid grid-cols-3 divide-x">
            <div className="p-3 text-center">
              <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Billed</p>
              <p className="mt-0.5 text-base font-semibold tabular-nums">{inr(order.total)}</p>
            </div>
            <div className="p-3 text-center">
              <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Paid</p>
              <PaidAmount amount={order.advance} className="mt-0.5 block text-base" />
            </div>
            <div className="bg-red-500/5 p-3 text-center">
              <p className="text-[10px] font-medium uppercase tracking-wide text-red-600/80 dark:text-red-400/80">Balance due</p>
              <BalanceDue amount={order.balance} paidLabel={inr(order.balance)} className="mt-0.5 block text-base" />
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Amount received</Label>
            <NumberInput min={0} max={effectiveBalance} value={amount} onChange={(v) => { setAmountEdited(true); setAmount(Math.min(v, effectiveBalance)); }} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Payment date</Label>
            <DatePicker value={date} onChange={setDate} />
          </div>
          <div className="space-y-2">
            <Label>Payment method</Label>
            <Select value={payMethod} onValueChange={(v) => v && setPayMethod(v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["Cash", "UPI", "Card", "Bank Transfer"].map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="space-y-2">
          <Label>Note (optional)</Label>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        </div>

        <DialogFooter>
          <Button variant="outline" className="h-11 px-4 text-base sm:h-8 sm:px-2.5 sm:text-sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button className="h-11 px-4 text-base sm:h-8 sm:px-2.5 sm:text-sm" onClick={save} disabled={recordPayment.isPending || !amount}>
            {recordPayment.isPending ? "Saving…" : "Record payment"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

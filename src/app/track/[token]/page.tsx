import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { Phone } from "lucide-react";
import { createServiceClient } from "@/lib/supabase/service";
import { fetchPublicOrderStatus, type PublicFlowItem } from "@/lib/public-order-status";
import { normalizeIndianMobile } from "@/lib/business-rules";
import { inr, fmtDate } from "@/lib/format";
import { buildUpiLink, isValidUpiId, type ShopLinks } from "@/lib/shop-links";
import { WhatsAppButton } from "@/components/ui/whatsapp-button";
import { TrackChat } from "@/components/track/track-chat";
import { OrderCollapse } from "@/components/track/order-collapse";

/** Link-preview tags so a shared tracking link shows a proper card in WhatsApp and other chat apps. */
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const data = await fetchPublicOrderStatus(token);
  if (!data) return { title: "Order Status" };

  const { customerName, shopName, items } = data;
  const title = shopName ? `${shopName} — Order Status` : "Order Status";
  const first = items[0];
  const description = first
    ? `${customerName || "Customer"}'s ${first.number} is at "${first.stageName}".${first.balance > 0 ? ` Balance due ${inr(first.balance)}.` : ""}`
    : `Track ${customerName || "your"} order${items.length > 1 ? "s" : ""} with ${shopName || "us"}.`;

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") || "https"}://${h.get("host")}`;
  return { title, description, openGraph: { title, description, images: [{ url: `${origin}/api/branding/icon` }] } };
}

function StageBadge({ item }: { item: PublicFlowItem }) {
  return (
    <span className="shrink-0 rounded-full px-2.5 py-1 text-xs font-medium text-white" style={{ backgroundColor: item.stageColor }}>
      {item.stageName}
    </span>
  );
}

export default async function CustomerOrderStatusPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const data = await fetchPublicOrderStatus(token);
  if (!data) notFound();

  const { customerName, loyaltyPoints, shopName, shopPhone, shopLogoDataUrl, salesDue, items } = data;
  const db = createServiceClient();
  const waHref = shopPhone ? `https://wa.me/91${normalizeIndianMobile(shopPhone)}` : "";
  const flowDue = items.reduce((t, o) => t + o.balance, 0);
  const totalDue = flowDue + salesDue;
  // "Pay by UPI" shows only when the shop has set its UPI ID; customers pay directly and the shop marks the payment received.
  const upiRow = db ? (await db.from("app_settings").select("value").eq("key", "shopLinks").maybeSingle()).data : null;
  const upiLinks = (upiRow?.value as Partial<ShopLinks> | null) ?? null;
  const upiHref = upiLinks?.upiId && isValidUpiId(upiLinks.upiId) && totalDue > 0 ? buildUpiLink({ upiId: upiLinks.upiId, upiName: upiLinks.upiName ?? "" }, totalDue, "Order dues") : "";
  const payNowHref = shopPhone
    ? `https://wa.me/91${normalizeIndianMobile(shopPhone)}?text=${encodeURIComponent(`Hi, I'd like to pay ${inr(totalDue)} towards my dues.`)}`
    : "";
  const ordersWithDue = items.filter((o) => o.balance > 0);

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-4 py-8 sm:p-6">
      <div className="space-y-2">
        <div className="flex items-center gap-3">
          {shopLogoDataUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- data: URL from shop settings, not an optimizable remote image
            <img src={shopLogoDataUrl} alt={shopName || "Shop logo"} className="size-11 shrink-0 rounded-lg border bg-white object-contain" />
          )}
          <h1 className="text-lg font-semibold">{shopName || "Order Status"}</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Dear <span className="text-lg font-bold text-foreground">{customerName || "Customer"}</span>, here&apos;s where your order{items.length > 1 ? "s" : ""} stand.
        </p>
        {totalDue > 0 && (
          <div className="space-y-1.5">
            <p className="text-base font-bold text-red-600 dark:text-red-400">
              Total Due: {inr(totalDue)}
              <span className="ml-1.5 text-xs font-medium text-red-600/80 dark:text-red-400/80">
                (Product Sale {inr(salesDue)} + Orders {inr(flowDue)})
              </span>
            </p>
            {ordersWithDue.length > 0 && (
              <ul className="space-y-0.5 text-xs text-muted-foreground">
                {ordersWithDue.map((o) => (
                  <li key={o.id} className="flex justify-between gap-2">
                    <span>{o.number}</span>
                    <span className="font-medium text-red-600/90 tabular-nums dark:text-red-400/90">{inr(o.balance)}</span>
                  </li>
                ))}
              </ul>
            )}
            {upiHref && (
              <a href={upiHref} className="inline-flex h-11 items-center justify-center rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground sm:h-9">
                Pay by UPI
              </a>
            )}
            {payNowHref && <WhatsAppButton href={payNowHref} label="Pay Now" className="h-11 sm:h-7" />}
          </div>
        )}
      </div>

      {loyaltyPoints > 0 && (
        <div className="rounded-lg border bg-muted/30 px-4 py-2.5 text-sm">
          <span className="font-medium">🎁 {loyaltyPoints} loyalty points</span> <span className="text-muted-foreground">available on your next order</span>
        </div>
      )}

      {items.length === 0 && <p className="text-sm text-muted-foreground">No orders found for this link.</p>}

      {items.map((item, idx) => (
        <OrderCollapse
          key={item.id}
          defaultOpen={idx === 0}
          summary={
            <div className="flex min-w-0 items-center justify-between gap-3">
              <p className="truncate text-sm font-semibold">{item.title || item.number}</p>
              <StageBadge item={item} />
            </div>
          }
        >
          <div className="hidden items-start justify-between gap-4 sm:flex">
            <p className="text-sm font-semibold">{item.title || item.number}</p>
            <StageBadge item={item} />
          </div>
          <p className="text-xs text-muted-foreground">
            {item.number}
            {item.flowName ? ` · ${item.flowName}` : ""}
            {item.dueDate && !item.isFinal && (
              <>
                {" · Expected: "}
                <span className="font-medium text-emerald-600 dark:text-emerald-400">{fmtDate(item.dueDate)}</span>
              </>
            )}
          </p>

          <div className="-mx-1 flex gap-x-1 gap-y-2 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {item.timeline.map((step, i) => (
              <div key={`${step.name}-${i}`} className="flex shrink-0 items-center">
                <div className={`flex flex-col items-center gap-1 ${step.done ? "" : "opacity-40"}`}>
                  <span className="size-3 rounded-full" style={{ backgroundColor: step.color }} />
                  <span className="whitespace-nowrap text-[11px] font-medium">{step.name}</span>
                  <span className="whitespace-nowrap text-[10px] text-muted-foreground">{step.when ? fmtDate(step.when) : "—"}</span>
                </div>
                {i < item.timeline.length - 1 && <span className="mx-1.5 mb-4 shrink-0 text-muted-foreground/40">→</span>}
              </div>
            ))}
          </div>

          <div className="flex justify-between border-t pt-3 text-sm font-semibold">
            <span>Balance due</span>
            <span className={`tabular-nums ${item.balance > 0 ? "text-red-600 dark:text-red-400" : ""}`}>{inr(item.balance)}</span>
          </div>
        </OrderCollapse>
      ))}

      <TrackChat token={token} shopPhone={shopPhone} />

      <div className="flex flex-wrap gap-2 border-t pt-4">
        {waHref && <WhatsAppButton href={waHref} label="Message us" className="h-11 sm:h-8" />}
        {shopPhone && (
          <a href={`tel:${shopPhone}`} className="inline-flex h-11 items-center gap-1.5 rounded-md border px-3 text-sm font-medium hover:bg-muted sm:h-8">
            <Phone className="size-4" /> Call {shopName || "us"}
          </a>
        )}
      </div>

      <p className="pt-2 text-center text-xs text-muted-foreground">{shopName || "Your Boutique"}</p>
    </div>
  );
}

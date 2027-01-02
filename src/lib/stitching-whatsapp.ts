// Editable WhatsApp templates for orders — mirrors sales-whatsapp.ts. Previously
// hardcoded in business-rules.ts; now stored in app_settings and editable from Settings so a
// shop can customize wording, same as Sales WhatsApp templates.
import type { WhatsAppMessageType } from "@/lib/business-rules";

export type StitchingWhatsAppTemplates = Record<WhatsAppMessageType, string>;

/** Neutral wording — works for any business. */
export const DEFAULT_STITCHING_WHATSAPP_TEMPLATES: StitchingWhatsAppTemplates = {
  received: "Dear *{name}* 🙏\n\nYour order *{order_id}* has been received at *{shop_name}*.\n🗓️ Due date: *{delivery_date}*\nWe will let you know as soon as it is ready. Thank you!\n📞 {shop_phone}{website_line}{track_link}",
  ready: "Dear *{name}* ✅\n\nYour order *{order_id}* is *READY!* 🎉\n{item}. Please collect it soon.{balance_line}\n📞 *{shop_phone}*\n_{shop_name}_",
  overdue: "Dear *{name}* 🙏\n\nYour order *{order_id}* was due on *{delivery_date}* and is still in progress.\nWe sincerely apologise for the delay and will let you know as soon as it is ready. 🙏\n📞 {shop_phone}\n_{shop_name}_{website_line}",
  delivered: "Dear *{name}* 💐\nThank you for choosing *{shop_name}*! We hope you are happy with your order.{review_line}{website_line}",
  payment: "Dear *{name}* 🙏\nPayment of *₽{balance}* received. Thank you! 💚\n_{shop_name}_{website_line}",
  paymentDue: "Dear *{name}* 🙏\n\n₽{balance} is due against your order *{order_id}*.\nPlease clear it at your earliest convenience.\n📞 {shop_phone}\n_{shop_name}_",
};

/** Garment-style wording for Fashion / Tailoring businesses. */
export const FASHION_WHATSAPP_TEMPLATES: StitchingWhatsAppTemplates = {
  received: "Dear *{name}* 🙏\n\nYour order *{order_id}* has been received at *{shop_name}*.\n🗓️ Delivery date: *{delivery_date}*\nWe will let you know when your outfit is ready. Thank you! 🌸\n📞 {shop_phone}{website_line}{track_link}",
  ready: "Dear *{name}* ✅\n\nYour outfit is *READY!* 🎉\nOrder *{order_id}* — {item}. Please collect it soon.{balance_line}\n📞 *{shop_phone}*\n_{shop_name}_ 🌸",
  overdue: "Dear *{name}* 🙏\n\nYour order *{order_id}* was due on *{delivery_date}* and is still being prepared.\nWe sincerely apologise for the delay and will let you know as soon as your outfit is ready. 🙏\n📞 {shop_phone}\n_{shop_name}_{website_line}",
  delivered: "Dear *{name}* 💐\nThank you for collecting your outfit from *{shop_name}*! We hope you love it. 😍{review_line}{website_line}",
  payment: "Dear *{name}* 🙏\nPayment of *₽{balance}* received. Thank you! 💚\n_{shop_name}_ ✂️{website_line}",
  paymentDue: "Dear *{name}* 🙏\n\n₽{balance} is due against your order *{order_id}*.\nPlease clear it at your earliest convenience.\n📞 {shop_phone}\n_{shop_name}_",
};

/** The starting wording for a business: garment-style for Fashion / Tailoring, neutral for everyone else. */
export function defaultWhatsAppTemplates(fashion: boolean): StitchingWhatsAppTemplates {
  return fashion ? FASHION_WHATSAPP_TEMPLATES : DEFAULT_STITCHING_WHATSAPP_TEMPLATES;
}

export const STITCHING_WHATSAPP_LABELS: Record<WhatsAppMessageType, string> = {
  received: "Order received",
  ready: "Order ready",
  overdue: "Order overdue",
  delivered: "Order delivered",
  payment: "Payment received",
  paymentDue: "Payment due",
};

export const STITCHING_WHATSAPP_VARIABLES = [
  "{name}",
  "{order_id}",
  "{delivery_date}",
  "{item}",
  "{balance}",
  "{shop_name}",
  "{shop_phone}",
  "{website_line}",
  "{review_line}",
  "{balance_line}",
  "{track_link}",
];

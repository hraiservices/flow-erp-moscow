/** Support contact, configured per deployment via env (no built-in defaults). */
export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "";
export const SUPPORT_PHONE = process.env.NEXT_PUBLIC_SUPPORT_PHONE || "";
export const SUPPORT_WEBSITE = process.env.NEXT_PUBLIC_SUPPORT_WEBSITE || "";

/** wa.me expects digits only, no "+". */
export function supportWhatsAppHref(): string {
  return `https://wa.me/${SUPPORT_PHONE.replace(/\D/g, "")}`;
}

/**
 * WhatsApp share links (Feature: share an invoice via WhatsApp).
 *
 * Two shapes, both from the wa.me pattern already used by the footer
 * and contact page (`https://wa.me/8801862685903`):
 * - with a valid Bangladeshi customer number: wa.me/<880…>?text=…
 *   so the message opens straight into that customer's chat;
 * - without one (walk-in, missing or malformed number): wa.me/?text=…
 *   so WhatsApp asks the user to pick a recipient.
 *
 * Customer phone numbers are stored as unvalidated free text, so the
 * normaliser is strict: it only accepts digit strings it can map to a
 * Bangladeshi mobile (8801XXXXXXXXX). Anything else falls back to the
 * generic share — a mistyped number must never send an invoice to a
 * stranger.
 */
export function normalizeBdPhone(
  phone: string | null | undefined,
): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 13 && digits.startsWith("880")) return digits;
  if (digits.length === 11 && digits.startsWith("01")) {
    return `880${digits.slice(1)}`;
  }
  if (digits.length === 10 && digits.startsWith("1")) {
    return `880${digits}`;
  }
  return null;
}

export function buildWhatsAppShareUrl(
  message: string,
  phone?: string | null,
): string {
  const to = normalizeBdPhone(phone ?? null);
  const text = encodeURIComponent(message);
  return to ? `https://wa.me/${to}?text=${text}` : `https://wa.me/?text=${text}`;
}

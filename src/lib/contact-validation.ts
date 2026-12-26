/**
 * Shared contact-form validation (owner, 2026-12-25): name and an
 * 11-digit Bangladeshi mobile number are required so the owner can
 * actually reply — anonymous messages could not be answered. Used
 * by both the client panel (instant error) and the server action
 * (never trust the client). Spaces/hyphens and a +880/880 prefix
 * are normalised to the local 01XXXXXXXXX form.
 */
export type ContactFieldError = "nameInvalid" | "phoneInvalid" | "invalid";

export function normalizeBdPhone(raw: string): string {
  const compact = raw.replace(/[\s-]/g, "");
  if (compact.startsWith("+880")) return `0${compact.slice(4)}`;
  if (compact.startsWith("880")) return `0${compact.slice(3)}`;
  return compact;
}

export function validateContact(input: {
  name: string;
  phone: string;
  message: string;
}): { ok: true; name: string; phone: string; message: string } | { ok: false; error: ContactFieldError } {
  const name = input.name.trim().slice(0, 80);
  const phone = normalizeBdPhone(input.phone.trim()).slice(0, 30);
  const message = input.message.trim().slice(0, 2000);
  if (!name) return { ok: false, error: "nameInvalid" };
  if (!/^01\d{9}$/.test(phone)) return { ok: false, error: "phoneInvalid" };
  if (message.length < 3) return { ok: false, error: "invalid" };
  return { ok: true, name, phone, message };
}

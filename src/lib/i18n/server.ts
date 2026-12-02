import { cookies } from "next/headers";
import {
  LOCALE_COOKIE,
  getDictionary,
  type Dictionary,
  type Locale,
} from "@/lib/i18n/dictionary";

/**
 * Server-side locale — the language the user picked with the toggle.
 * The toggle writes the same value to localStorage (for client
 * components) and to this cookie (for server components), so a page
 * renders in Bangla on the server too, not only in client forms.
 * Anything else falls back to English.
 */
export async function getServerLocale(): Promise<Locale> {
  const store = await cookies();
  return store.get(LOCALE_COOKIE)?.value === "bn" ? "bn" : "en";
}

export async function getServerDictionary(): Promise<Dictionary> {
  return getDictionary(await getServerLocale());
}

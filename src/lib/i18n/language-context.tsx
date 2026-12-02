"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  LOCALE_COOKIE,
  getDictionary,
  type Dictionary,
  type Locale,
} from "@/lib/i18n/dictionary";

const STORAGE_KEY = LOCALE_COOKIE;

type LanguageContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: Dictionary;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

/*
 * The persisted language lives in a tiny external store (useSyncExternalStore)
 * instead of state set inside an effect: hydration renders the server
 * snapshot ("en") first, then syncs to the stored language without a
 * hydration mismatch or a setState-in-effect.
 */
function readStoredLocale(): Locale {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "bn" ? "bn" : "en";
  } catch {
    return "en";
  }
}

let currentLocale: Locale =
  typeof window === "undefined" ? "en" : readStoredLocale();
const listeners = new Set<() => void>();

function emitLocaleChange(): void {
  listeners.forEach((listener) => listener());
}

function subscribeLocale(callback: () => void): () => void {
  listeners.add(callback);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      currentLocale = readStoredLocale();
      emitLocaleChange();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

function getLocaleSnapshot(): Locale {
  return currentLocale;
}

function getLocaleServerSnapshot(): Locale {
  return "en";
}

function persistLocale(next: Locale): void {
  currentLocale = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
    // The same value in a cookie, so server components render in the
    // picked language too (see lib/i18n/server).
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; SameSite=Lax`;
  } catch {
    // Storage unavailable — the choice still applies for this session.
  }
  emitLocaleChange();
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const locale = useSyncExternalStore(
    subscribeLocale,
    getLocaleSnapshot,
    getLocaleServerSnapshot,
  );

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((next: Locale) => persistLocale(next), []);

  const value = useMemo<LanguageContextValue>(
    () => ({ locale, setLocale, t: getDictionary(locale) }),
    [locale, setLocale],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used inside <LanguageProvider>");
  return ctx;
}

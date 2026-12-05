/*
 * The persisted theme lives in a tiny external store
 * (useSyncExternalStore) instead of state set inside an effect: the
 * root layout's pre-paint script applies the saved theme before
 * first paint, hydration renders the server snapshot ("light")
 * first, then syncs to the stored theme without a hydration
 * mismatch or a setState-in-effect — the same pattern as the
 * persisted language in lib/i18n/language-context.tsx.
 */

/** localStorage key for the saved theme ("light" | "dark"). */
export const THEME_STORAGE_KEY = "flexpharma-theme";

export type Theme = "light" | "dark";

function readStoredTheme(): Theme {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === "dark"
      ? "dark"
      : "light";
  } catch {
    return "light";
  }
}

/** The theme currently applied to <html> (the pre-paint script's doing). */
let currentTheme: Theme =
  typeof window === "undefined"
    ? "light"
    : document.documentElement.classList.contains("dark")
      ? "dark"
      : readStoredTheme();

const listeners = new Set<() => void>();

function emitThemeChange(): void {
  listeners.forEach((listener) => listener());
}

export function subscribeTheme(callback: () => void): () => void {
  listeners.add(callback);
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY) {
      applyTheme(readStoredTheme());
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

export function getThemeSnapshot(): Theme {
  return currentTheme;
}

export function getServerThemeSnapshot(): Theme {
  return "light";
}

export function applyTheme(theme: Theme): void {
  currentTheme = theme;
  document.documentElement.classList.toggle("dark", theme === "dark");
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Private mode / blocked storage: the theme still flips for this
    // visit, it just won't be remembered.
  }
  emitThemeChange();
}

export function toggleTheme(): void {
  applyTheme(currentTheme === "dark" ? "light" : "dark");
}

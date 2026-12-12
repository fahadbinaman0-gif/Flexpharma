/*
 * The persisted theme lives in a tiny external store
 * (useSyncExternalStore) instead of state set inside an effect: the
 * root layout's pre-paint script applies the saved theme before
 * first paint, hydration renders the server snapshot ("light")
 * first, then syncs to the stored theme without a hydration
 * mismatch or a setState-in-effect — the same pattern as the
 * persisted language in lib/i18n/language-context.tsx.
 *
 * The stored value is the user's PREFERENCE: "light", "dark", or
 * "system" (follow the OS prefers-color-scheme, reacting live to OS
 * changes). The APPLIED theme is always light or dark. Users with
 * no stored choice keep the historical default — light — rather
 * than being silently switched to System; System is opt-in from
 * the header menu.
 */

/** localStorage key for the saved theme preference. */
export const THEME_STORAGE_KEY = "flexpharma-theme";

/** What the user picked in the header menu. */
export type ThemePreference = "light" | "dark" | "system";

/** What is actually applied to <html>. */
export type Theme = "light" | "dark";

export const THEME_PREFERENCES: readonly ThemePreference[] = [
  "light",
  "dark",
  "system",
];

/**
 * Parse a stored value into a preference. Legacy values ("light" /
 * "dark" from before System existed) keep working; anything else —
 * missing, empty, or corrupted — falls back to light, the
 * historical no-choice default.
 */
export function parseThemePreference(value: unknown): ThemePreference {
  return value === "dark" || value === "system" ? value : "light";
}

/** Resolve a preference against the OS colour scheme. */
export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): Theme {
  if (preference === "system") {
    return systemPrefersDark ? "dark" : "light";
  }
  return preference;
}

export interface ThemeState {
  preference: ThemePreference;
  resolved: Theme;
}

const SERVER_THEME_STATE: ThemeState = {
  preference: "light",
  resolved: "light",
};

function systemPrefersDark(): boolean {
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
}

function readStoredPreference(): ThemePreference {
  try {
    return parseThemePreference(
      window.localStorage.getItem(THEME_STORAGE_KEY),
    );
  } catch {
    return "light";
  }
}

/*
 * The current preference + applied theme. The pre-paint script has
 * already put the matching class on <html>, so resolving the stored
 * preference here agrees with what is on screen.
 */
let currentState: ThemeState =
  typeof window === "undefined"
    ? SERVER_THEME_STATE
    : (() => {
        const preference = readStoredPreference();
        return {
          preference,
          resolved: resolveTheme(preference, systemPrefersDark()),
        };
      })();

const listeners = new Set<() => void>();

function emitThemeChange(): void {
  listeners.forEach((listener) => listener());
}

function setThemeState(
  preference: ThemePreference,
  resolved: Theme,
): void {
  if (
    currentState.preference === preference &&
    currentState.resolved === resolved
  ) {
    return;
  }
  currentState = { preference, resolved };
  document.documentElement.classList.toggle("dark", resolved === "dark");
  document.documentElement.style.colorScheme = resolved;
  emitThemeChange();
}

/*
 * While System is selected, follow OS colour-scheme changes live.
 * The listener is registered once (first subscriber) and stays for
 * the page's life; it is a no-op unless the preference is System,
 * so picking Light/Dark stops following immediately.
 */
let watchingSystemTheme = false;

function watchSystemTheme(): void {
  if (watchingSystemTheme) return;
  watchingSystemTheme = true;
  try {
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    query.addEventListener("change", (event) => {
      if (currentState.preference === "system") {
        setThemeState("system", event.matches ? "dark" : "light");
      }
    });
  } catch {
    // No matchMedia: System simply resolves once, at pick time.
  }
}

export function subscribeTheme(callback: () => void): () => void {
  listeners.add(callback);
  watchSystemTheme();
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY) {
      const preference = parseThemePreference(event.newValue);
      setThemeState(
        preference,
        resolveTheme(preference, systemPrefersDark()),
      );
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

export function getThemeSnapshot(): ThemeState {
  return currentState;
}

export function getServerThemeSnapshot(): ThemeState {
  return SERVER_THEME_STATE;
}

/** Pick a preference: apply it now and remember it for next visit. */
export function applyThemePreference(preference: ThemePreference): void {
  setThemeState(
    preference,
    resolveTheme(preference, systemPrefersDark()),
  );
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Private mode / blocked storage: the theme still flips for this
    // visit, it just won't be remembered.
  }
}

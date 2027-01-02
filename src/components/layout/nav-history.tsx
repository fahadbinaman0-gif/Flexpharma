"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * In-app navigation stack (owner, 2026-12-31: back felt slow).
 * Records the pathnames visited in this tab so the back button
 * can tell whether the previous page is exactly where it points.
 * When it is, going back uses the browser history — the previous
 * page comes straight from the client cache, instantly, with its
 * scroll position — instead of a fresh server round trip to
 * re-render a page the user was just looking at.
 */
const KEY = "flexpharma-nav-stack";

function readStack(): string[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((p): p is string => typeof p === "string")
      : [];
  } catch {
    return [];
  }
}

/** True when the previous in-app page is the back button's target. */
export function canGoBackTo(href: string): boolean {
  if (typeof window === "undefined") return false;
  const target = href.split(/[?#]/)[0];
  const stack = readStack();
  return stack.length >= 2 && stack[stack.length - 2] === target;
}

export function NavHistoryTracker() {
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname) return;
    try {
      let stack = readStack();
      // Landed back on the page before last (browser/back button):
      // pop the page we came from so the stack stays truthful.
      if (stack.length >= 2 && stack[stack.length - 2] === pathname) {
        stack = stack.slice(0, -1);
      }
      if (stack[stack.length - 1] !== pathname) {
        stack = [...stack, pathname].slice(-20);
      }
      sessionStorage.setItem(KEY, JSON.stringify(stack));
    } catch {
      // Storage unavailable (private mode): back simply uses the
      // normal link navigation, as before.
    }
  }, [pathname]);
  return null;
}

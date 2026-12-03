"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useLanguage } from "@/lib/i18n/language-context";
import type { ToastKey } from "@/lib/server/redirect-with-toast";

/**
 * Shows the popup a redirect carried, once. Saves end in a redirect
 * (see redirectWithToast), so the form that submitted is already
 * gone — this listener, mounted in the root layout, reads the
 * ?toast= key on arrival, shows the popup, then strips the parameter
 * so a refresh does not show it again. Unknown keys are ignored.
 */
export function ToastListener() {
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const shownFor = useRef<string | null>(null);

  useEffect(() => {
    const key = searchParams.get("toast");
    if (!key) {
      // The parameter is gone (stripped below) — a later save may
      // carry the same key again, so forget the one just shown.
      shownFor.current = null;
      return;
    }
    if (shownFor.current === key) return;
    const message: Record<ToastKey, string> = {
      saved: t.common.saved,
      "order-completed": t.sales.orderCompleted,
    };
    if (!(key in message)) return;
    shownFor.current = key;
    toast.success(message[key as ToastKey]);
    const rest = new URLSearchParams(searchParams);
    rest.delete("toast");
    const query = rest.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }, [searchParams, pathname, router, t]);

  return null;
}

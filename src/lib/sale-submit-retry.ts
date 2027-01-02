/**
 * Retry a POS sale submission whose response was lost (owner
 * 2026-12-31): the sale action can take seconds on a mobile
 * connection, and when the response drops the counter saw
 * "Sale could not be completed" even though the server had
 * saved the sale and opened its invoice. Retrying is safe
 * because every attempt sends the SAME idempotency key — the
 * create_sale RPC returns the existing sale for a repeated
 * key instead of recording a duplicate.
 *
 * Only a THROWN attempt retries (network/server failure).
 * A returned { ok: false } refusal is the caller's to show.
 * A Next.js redirect interrupt (NEXT_REDIRECT digest) is
 * NEVER retried: the sale already succeeded and the router
 * is navigating — retrying it re-ran the sale action twice
 * more, showed "Connection slow" on every good sale and
 * reloaded the invoice (owner report 2027-01-01, log
 * evidence: POST /pos repeated at +1s/+2s backoff after
 * each invoice opened).
 */
export async function submitSaleWithRetry<T>(
  attempt: () => Promise<T>,
  options?: {
    /** Backoff before each retry, ms. Default 1s then 2s. */
    delaysMs?: number[];
    onRetry?: (retryNumber: number) => void;
    sleep?: (ms: number) => Promise<void>;
  },
): Promise<T> {
  const delays = options?.delaysMs ?? [400, 900];
  const sleep =
    options?.sleep ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  let lastError: unknown;
  for (let i = 0; i <= delays.length; i++) {
    try {
      return await attempt();
    } catch (error) {
      if (isRedirectInterrupt(error)) throw error;
      lastError = error;
      if (i === delays.length) break;
      options?.onRetry?.(i + 1);
      await sleep(delays[i]);
    }
  }
  throw lastError;
}

/** Next.js redirect()/notFound() interrupts carry a digest. */
export function isRedirectInterrupt(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const digest = (error as { digest?: unknown }).digest;
  return typeof digest === "string" && digest.startsWith("NEXT_REDIRECT");
}

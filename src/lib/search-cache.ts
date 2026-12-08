/**
 * Client-side search cache (2026-12-08): shopkeepers search the same
 * medicines all day, and every new query costs a server round trip
 * (on a cold function: seconds). Results are cached per normalized
 * query for 60 s, so a repeated search answers at once with no
 * network at all. The catalog barely changes inside an hour, and a
 * sale always re-checks stock and prices on the server, so a
 * seconds-old suggestion row cannot oversell or misprice.
 */
const TTL_MS = 60_000;
const MAX_ENTRIES = 60;

type Entry = { at: number; value: unknown };

const cache = new Map<string, Entry>();

export function searchCacheKey(scope: string, term: string): string {
  return `${scope}:${term.trim().toLowerCase()}`;
}

export function getCachedSearch<T>(key: string): T | undefined {
  const hit = cache.get(key);
  if (!hit) return undefined;
  if (Date.now() - hit.at > TTL_MS) {
    cache.delete(key);
    return undefined;
  }
  return hit.value as T;
}

export function setCachedSearch(key: string, value: unknown): void {
  if (!cache.has(key) && cache.size >= MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), value });
}

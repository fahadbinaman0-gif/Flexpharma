import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for the Supabase server-client factory: it must stop
 * prerendering with `await connection()` BEFORE building the client.
 * The client constructor reads the session clock (Date.now()); Next 16
 * treats that as an unstable value during prerendering and the page
 * fails with a 500 — seen live on /medicines (digest 1929004280).
 * The dashboard layout's own connection() does not shield the page
 * segments, so the factory itself must do it.
 */
const factoryPath = path.resolve(
  __dirname,
  "../../src/lib/supabase/server.ts",
);
const source = readFileSync(factoryPath, "utf8");

describe("Supabase server client factory (static checks)", () => {
  it("awaits connection() before building the client", () => {
    const connectionAt = source.indexOf("await connection()");
    const clientAt = source.indexOf("createServerClient<Database>(");
    expect(connectionAt).toBeGreaterThan(-1);
    expect(clientAt).toBeGreaterThan(-1);
    expect(connectionAt).toBeLessThan(clientAt);
  });

  it("still reads the session from cookies", () => {
    expect(source).toContain("await cookies()");
  });
});

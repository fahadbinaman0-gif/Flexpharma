import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/**
 * Regression test for the 2026-11-29 /medicines 500 (digest 1929004280).
 *
 * The Medicines page failed at request time with "Functions cannot be
 * passed directly to Client Components unless you explicitly expose it
 * by marking it with 'use server'". The cause was inline async
 * functions passed as form actions (`action={async () => {...}}`):
 * in this Next.js version they are not recognised as Server Actions
 * when the form renders, so the whole page 500s. The same latent bug
 * sat on every detail page with an action button (confirm / reverse /
 * deactivate / verify) — the only reason /admin/subscriptions kept
 * loading was that its Verify forms render only when a payment is
 * pending (there were none).
 *
 * The fix: pass the Server Action directly (`action={seedDemoDataAction}`)
 * or with bound arguments (`action={verifySubscriptionPaymentAction.bind(null, id, true)}`).
 * This test scans the app source so an inline form action cannot come
 * back silently.
 */
function collectFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === "node_modules" || entry === ".next") continue;
      collectFiles(full, out);
    } else if (/\.(ts|tsx)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

describe("form actions", () => {
  it("never passes an inline async function as a form action (use a direct Server Action reference or .bind)", () => {
    const srcDir = path.resolve(__dirname, "../../src");
    const bad: string[] = [];
    for (const file of collectFiles(srcDir)) {
      const text = readFileSync(file, "utf8");
      for (const line of text.split("\n")) {
        const trimmed = line.trim();
        // Comments explain the rule with the pattern in backticks; only
        // real JSX counts.
        if (trimmed.startsWith("*") || trimmed.startsWith("//")) continue;
        if (/action=\{async \(\)/.test(line)) {
          bad.push(`${path.relative(srcDir, file)}: ${trimmed}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});

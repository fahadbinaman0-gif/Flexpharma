import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { submitSaleWithRetry } from "@/lib/sale-submit-retry";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const noSleep = async () => {};

describe("POS sale submit retry (owner 2026-12-31)", () => {
  it("returns the first success without retrying", async () => {
    const attempt = vi.fn(async () => ({ ok: true }));
    const onRetry = vi.fn();
    await expect(
      submitSaleWithRetry(attempt, { onRetry, sleep: noSleep }),
    ).resolves.toEqual({ ok: true });
    expect(attempt).toHaveBeenCalledTimes(1);
    expect(onRetry).not.toHaveBeenCalled();
  });

  it("retries a thrown attempt twice more, then succeeds", async () => {
    let calls = 0;
    const attempt = vi.fn(async () => {
      calls += 1;
      if (calls < 3) throw new Error("response lost");
      return { ok: true };
    });
    const onRetry = vi.fn();
    await expect(
      submitSaleWithRetry(attempt, { onRetry, sleep: noSleep }),
    ).resolves.toEqual({ ok: true });
    expect(attempt).toHaveBeenCalledTimes(3);
    expect(onRetry).toHaveBeenCalledTimes(2);
  });

  it("throws the last error after all retries fail", async () => {
    const attempt = vi.fn(async () => {
      throw new Error("still down");
    });
    await expect(
      submitSaleWithRetry(attempt, { sleep: noSleep }),
    ).rejects.toThrow("still down");
    expect(attempt).toHaveBeenCalledTimes(3);
  });

  it("a returned refusal is not retried", async () => {
    const attempt = vi.fn(async () => ({ ok: false, error: "no stock" }));
    await expect(
      submitSaleWithRetry(attempt, { sleep: noSleep }),
    ).resolves.toEqual({ ok: false, error: "no stock" });
    expect(attempt).toHaveBeenCalledTimes(1);
  });

  it("never retries a Next.js redirect interrupt", async () => {
    const redirect = Object.assign(new Error("NEXT_REDIRECT"), {
      digest: "NEXT_REDIRECT;push;/sales/x/invoice;307;",
    });
    const attempt = vi.fn(async () => {
      throw redirect;
    });
    const onRetry = vi.fn();
    await expect(
      submitSaleWithRetry(attempt, { onRetry, sleep: noSleep }),
    ).rejects.toBe(redirect);
    expect(attempt).toHaveBeenCalledTimes(1);
    expect(onRetry).not.toHaveBeenCalled();
  });

  it("POS retries with the same form data and warns the sale may be saved", () => {
    const pos = read("src/components/sales/pos-screen.tsx");
    expect(pos).toContain("submitSaleWithRetry(");
    expect(pos).toContain("() => createSaleAction(formData)");
    expect(pos).toContain("t.pos.saleRetrying");
    expect(pos).toContain("t.pos.saleMayBeSaved");
    // Client-side invoice navigation: a server redirect throw
    // was retried as a lost response on every good sale.
    expect(pos).toContain("router.push(`/sales/${result.saleId}/invoice?toast=order-completed`)");
    const actions = read("src/lib/server/sale-actions.ts");
    expect(actions).toContain("return { ok: true, saleId: result.saleId };");
    expect(actions).not.toContain('redirectWithToast(`/sales/${result.saleId}/invoice`');
    expect(pos).not.toContain(
      "Sale could not be completed. Check your connection",
    );
    const dict = read("src/lib/i18n/dictionary.ts");
    expect(dict).toContain("saleRetrying:");
    expect(dict).toContain("saleMayBeSaved:");
    expect(dict).toContain("check Sales before ringing it again");
  });

  it("sale checks return coded failures instead of throwing", () => {
    const actions = read("src/lib/server/sale-actions.ts");
    expect(actions).toContain("error instanceof AuthError");
    expect(actions).toContain('"subscription_locked"');
    expect(actions).toContain('"not_a_member"');
    const membership = read("src/lib/server/membership.ts");
    // getMemberships retries a transient read once.
    expect(membership).toContain("({ data, error } = await load());");
  });

  it("functions are pinned to sin1 at project level", () => {
    const config = JSON.parse(read("vercel.json")) as {
      regions?: string[];
      functions?: unknown;
    };
    expect(config.regions).toEqual(["sin1"]);
    // The old app/** glob never matched src/app routes.
    expect(config.functions).toBeUndefined();
  });
});

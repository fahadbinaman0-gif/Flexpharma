import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for Google sign-in (owner request 2026-12-16).
 * Code side only: the Google provider is enabled in the Supabase
 * dashboard + Google Cloud console separately. This does NOT prove
 * a live Google login — that needs the provider configured first.
 */
const read = (p: string) =>
  readFileSync(path.resolve(__dirname, "../../", p), "utf8");
const button = read("src/components/auth/google-auth-button.tsx");
const login = read("src/app/(auth)/login/page.tsx");
const register = read("src/app/(auth)/register/page.tsx");
const callback = read("src/app/auth/callback/route.ts");
const proxy = read("src/proxy.ts");
const dictionary = read("src/lib/i18n/dictionary.ts");

describe("Google sign-in", () => {
  it("starts Supabase OAuth for google with same-origin callback", () => {
    expect(button).toContain("signInWithOAuth");
    expect(button).toContain('provider: "google"');
    expect(button).toContain("/auth/callback");
  });

  it("shows on login and register pages", () => {
    expect(login).toContain("GoogleAuthButton");
    expect(register).toContain("GoogleAuthButton");
  });

  it("callback routes new users to onboarding, existing to dashboard", () => {
    expect(callback).toContain("exchangeCodeForSession");
    expect(callback).toContain("/create-pharmacy");
    expect(callback).toContain('.eq("user_id", data.user.id)');
  });

  it("callback path is public in the proxy", () => {
    expect(proxy).toContain('"/auth/callback"');
  });

  it("has EN and BN labels", () => {
    expect(dictionary).toContain("Continue with Google");
    expect(dictionary).toContain("Google দিয়ে চালিয়ে যান");
  });
});

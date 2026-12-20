import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  hashDeveloperPassword,
  signDeveloperSession,
  throttleBlocked,
  throttleRecordFail,
  verifyDeveloperPassword,
  verifyDeveloperSession,
  type ThrottleState,
} from "@/lib/admin/developer-login";

describe("developer login crypto", () => {
  it("hashes with salt and verifies only the right password", () => {
    const cred = hashDeveloperPassword("fahad", "secret-pass-1");
    expect(cred.hash).not.toContain("secret");
    expect(verifyDeveloperPassword(cred, "fahad", "secret-pass-1")).toBe(true);
    expect(verifyDeveloperPassword(cred, "Fahad", "secret-pass-1")).toBe(true);
    expect(verifyDeveloperPassword(cred, "fahad", "wrong")).toBe(false);
    expect(verifyDeveloperPassword(cred, "other", "secret-pass-1")).toBe(false);
  });

  it("session token verifies, expires, and dies on password change", () => {
    const cred = hashDeveloperPassword("fahad", "secret-pass-1");
    const token = signDeveloperSession("svc-key", cred, 1_000_000);
    expect(verifyDeveloperSession(token, "svc-key", cred, 1_000_000)).toBe(true);
    expect(
      verifyDeveloperSession(token, "svc-key", cred, 1_000_000 + 13 * 3600_000),
    ).toBe(false);
    const changed = hashDeveloperPassword("fahad", "new-pass-123");
    expect(verifyDeveloperSession(token, "svc-key", changed, 1_000_000)).toBe(false);
    expect(verifyDeveloperSession(token, "other-key", cred, 1_000_000)).toBe(false);
    expect(verifyDeveloperSession("garbage", "svc-key", cred)).toBe(false);
  });

  it("throttles after 5 failures", () => {
    const state: ThrottleState = new Map();
    for (let i = 0; i < 5; i++) throttleRecordFail(state, "ip:user", 1000);
    expect(throttleBlocked(state, "ip:user", 1000)).toBe(true);
    expect(throttleBlocked(state, "ip:user", 1000 + 16 * 60_000)).toBe(false);
  });
});

describe("developer login wiring guards", () => {
  const read = (path: string) => readFileSync(path, "utf8");

  it("credential read is service-role only and never listed", () => {
    const sql = read("supabase/migrations/0050_developer_login.sql");
    expect(sql).toContain("revoke all on function public.get_developer_login() from anon, authenticated");
    expect(sql).toContain("s.key <> 'developer_login'");
    expect(sql).toContain("auth.role() = 'service_role'");
  });

  it("setting the login requires a platform-admin session", () => {
    const sql = read("supabase/migrations/0050_developer_login.sql");
    expect(sql).toContain("from public.platform_admins a where a.user_id = v_admin_id");
  });

  it("login page is public in proxy, panel redirects to it", () => {
    expect(read("src/proxy.ts")).toContain('"/admin/login"');
    expect(read("src/app/(admin)/layout.tsx")).toContain('redirect("/admin/login")');
  });

  it("cookie is httpOnly", () => {
    expect(read("src/lib/server/developer-login.ts")).toContain("httpOnly: true");
  });
});

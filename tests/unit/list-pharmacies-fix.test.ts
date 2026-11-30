import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Regression test for the 2026-11-29 /admin/pharmacies server error.
 *
 * list_pharmacies() (migration 0004) declared owner_email as text, but
 * auth.users.email is character varying(255). CREATE FUNCTION does not
 * check a PL/pgSQL body, and a plain SELECT does not care — so the
 * migration ran "Success" and the query returned rows in the SQL
 * Editor, yet every real call failed at RETURN QUERY with:
 *
 *   ERROR 42804: structure of query does not match function result type
 *   DETAIL: Returned type character varying(255) does not match
 *   expected type text in column 7.
 *
 * Migration 0008 fixes it by casting u.email to text. This test pins
 * that fix in place: any future rewrite of list_pharmacies() must
 * keep the cast (or change the declared type).
 */
describe("list_pharmacies email type fix (migration 0008)", () => {
  it("casts auth.users.email to text in the fixed function", () => {
    const sql = readFileSync(
      path.resolve(
        __dirname,
        "../../supabase/migrations/0008_fix_list_pharmacies_email_type.sql",
      ),
      "utf8",
    );
    expect(sql).toContain("u.email::text");
    expect(sql).toContain("create or replace function public.list_pharmacies()");
    // The admin gate must survive the rewrite.
    expect(sql).toContain("if not public.is_platform_admin() then");
    expect(sql).toContain("raise exception 'forbidden: platform admin only'");
  });

  it("the original migration 0004 still has the uncast email (the bug, kept as history)", () => {
    const sql = readFileSync(
      path.resolve(
        __dirname,
        "../../supabase/migrations/0004_list_pharmacies.sql",
      ),
      "utf8",
    );
    expect(sql).toContain("u.email,");
    expect(sql).not.toContain("u.email::text");
  });
});

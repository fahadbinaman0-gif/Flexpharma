import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Owner report 2027-01-01: /directory/forms and
// /directory/companies crashed in production with "Functions
// cannot be passed directly to Client Components" (Vercel log
// 04:34 UTC). DirectoryListRow lives in a "use client" file and
// took the icon COMPONENT as a prop; the Directory pages are
// Server Components, so every list page crashed. The row now
// takes a rendered icon element. Guard: no Directory page may
// pass a bare icon component again, and the dashboard error
// boundary must exist so a page crash never shows the
// framework's black error screen.
describe("directory client icon guard", () => {
  it("DirectoryListRow takes a rendered element, not a component", () => {
    const src = readFileSync(
      "src/components/directory/catalog-medicine-row.tsx",
      "utf8",
    );
    expect(src).toContain("icon: ReactNode");
    expect(src).not.toMatch(/icon: ComponentType/);
  });

  it("no Directory page passes a bare icon component", () => {
    const root = "src/app/(dashboard)/directory";
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? walk(path) : [path];
      });
    for (const file of walk(root).filter((f) => f.endsWith(".tsx"))) {
      const src = readFileSync(file, "utf8");
      // icon={<Pill ... />} is fine; icon={Pill} / icon={fn(...)} is not.
      // HubLinkCard on the Directory landing is a Server Component,
      // so icon={stat.icon} there is allowed.
      if (file.endsWith("directory/page.tsx")) continue;
      expect(src, file).not.toMatch(/icon=\{[A-Z]/);
      expect(src, file).not.toMatch(/icon=\{dosageFormIcon\(/);
    }
  });

  it("dashboard error boundary exists with Try again", () => {
    const boundary = readFileSync("src/app/(dashboard)/error.tsx", "utf8");
    expect(boundary).toContain("retry");
    expect(boundary).toContain("loadFailed");
  });
});

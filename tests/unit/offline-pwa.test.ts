import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Offline PWA, Phase 1 (2026-12-06): the app is installable
 * (manifest + icons) and a service worker caches the app shell and
 * static assets, so a shopkeeper can open Flexpharma from their
 * home screen and already-visited pages load without a network.
 * Data itself is NOT cached yet — that is Phase 2 (IndexedDB) and
 * Phase 3 (offline sales queue). These guards pin the two traps
 * that silently break Serwist on Next.js 16 + Turbopack +
 * cacheComponents: the route must compile at build time, and the
 * worker must not import `defaultCache`.
 */
const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../../", rel), "utf8");
const exists = (rel: string) => existsSync(path.resolve(__dirname, "../../", rel));

describe("offline PWA (static)", () => {
  it("the Next config wraps with Serwist's Turbopack integration", () => {
    const config = read("next.config.ts");
    expect(config).toContain('from "@serwist/turbopack"');
    expect(config).toContain("withSerwist");
    expect(config).toContain("withSerwist(nextConfig)");
    // @serwist/next is the webpack plugin — it silently does
    // nothing on Turbopack, so it must never be the one wired in.
    expect(config).not.toContain("@serwist/next");
  });

  it("the service worker never caches auth or API traffic", () => {
    const worker = read("src/app/sw.ts");
    expect(worker).toContain("NetworkOnly");
    expect(worker).toContain('"/api/"');
    expect(worker).toContain('"/auth/"');
    expect(worker).toContain("NetworkFirst");
    expect(worker).toContain("StaleWhileRevalidate");
    expect(worker).toContain('url: "/offline"');
    expect(worker).toContain("skipWaiting");
    expect(worker).toContain("clientsClaim");
    // Two copies of `serwist` break the offline fallback silently
    // (the fallback plugin's instanceof check fails), so the
    // ready-made defaultCache must never be imported — the header
    // comment above names it, which is why this checks the import.
    expect(worker).not.toMatch(/^import.*defaultCache/m);
  });

  it("the worker route compiles at build time, not per request", () => {
    const route = read("src/app/serwist/[path]/route.ts");
    expect(route).toContain("createSerwistRoute");
    expect(route).toContain('swSrc: "src/app/sw.ts"');
    // On Linux the package defaults to the WASM esbuild, which is
    // not installed — the build dies collecting page data. The
    // native esbuild is installed, so the route must force it.
    expect(route).toContain("useNativeEsbuild: true");
    // cacheComponents strips the segment configs Serwist needs to
    // prerender — without "use cache" the route goes dynamic and
    // esbuild runs on every request in production, where it does
    // not exist. The build route table must show ● /serwist/sw.js.
    expect(route).toContain('"use cache"');
    expect(route).toContain('cacheLife("max")');
    expect(route).toContain("generateStaticParams");
  });

  it("the manifest is installable with real icons", () => {
    const manifest = read("src/app/manifest.ts");
    expect(manifest).toContain('name: "Flexpharma"');
    expect(manifest).toContain('short_name: "Flexpharma"');
    expect(manifest).toContain('start_url: "/"');
    expect(manifest).toContain('display: "standalone"');
    expect(manifest).toContain("/icons/icon-192.png");
    expect(manifest).toContain("/icons/icon-512.png");
    expect(manifest).toContain("/icons/icon-maskable-512.png");
    expect(exists("public/icons/icon-192.png")).toBe(true);
    expect(exists("public/icons/icon-512.png")).toBe(true);
    expect(exists("public/icons/icon-maskable-512.png")).toBe(true);
    // ALL THREE icons carry the logo mark AND the "Flexpharma"
    // wordmark (2026-12-06, user: the splash showed only the mark).
    // The splash turned out to use the maskable icon, not the 512
    // "any" one — the first fix only changed the 512 and the splash
    // stayed bare after a delete + reinstall. The maskable keeps a
    // tighter composition so the wordmark survives the launcher's
    // safe-zone crop; the 192 is the same layout scaled down.
    const mark = readFileSync(
      path.resolve(__dirname, "../../", "public/flexpharma-mark.png"),
    );
    for (const icon of [
      "public/icons/icon-192.png",
      "public/icons/icon-512.png",
      "public/icons/icon-maskable-512.png",
    ]) {
      const bytes = readFileSync(path.resolve(__dirname, "../../", icon));
      expect(bytes.equals(mark)).toBe(false);
    }
  });

  it("the proxy lets logged-out browsers fetch the worker, manifest and offline page", () => {
    const proxy = read("src/proxy.ts");
    expect(proxy).toContain('"/serwist"');
    expect(proxy).toContain('"/manifest.webmanifest"');
    expect(proxy).toContain('"/offline"');
  });

  it("the offline fallback page exists in both languages", () => {
    const page = read("src/app/offline/page.tsx");
    expect(page).toContain("You&apos;re offline");
    expect(page).toContain("অফলাইনে আছেন");
  });

  it("the root layout registers the worker and caches navigations", () => {
    const layout = read("src/app/layout.tsx");
    expect(layout).toContain("SerwistProvider");
    expect(layout).toContain('swUrl="/serwist/sw.js"');
    // cacheOnNavigation MUST be true: App Router navigations are
    // soft (pushState), so with false a page reached from the
    // sidebar is never cached and its offline reload shows the
    // fallback instead (found live 2026-12-06 on /pos).
    expect(layout).toContain("cacheOnNavigation={true}");
    expect(layout).toContain("<OfflineBanner />");
  });

  it("the offline banner reads the connection without setState-in-effect", () => {
    const banner = read("src/components/offline-banner.tsx");
    expect(banner).toContain("useSyncExternalStore");
    expect(banner).toContain("t.common.offlineBanner");
    expect(banner).toContain("navigator.onLine");
  });

  it("the dictionary carries the offline banner in both languages", () => {
    const dictionary = read("src/lib/i18n/dictionary.ts");
    expect(dictionary).toContain("offlineBanner");
    expect(dictionary).toContain(
      '"You\'re offline — some pages may not load until you\'re back online."',
    );
    expect(dictionary).toContain(
      '"আপনি অফলাইনে আছেন — কিছু পাতা অনলাইনে না ফিরলে লোড হবে না।"',
    );
  });
});

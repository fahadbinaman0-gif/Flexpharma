/// <reference lib="webworker" />

// Flexpharma service worker (Serwist, Turbopack path).
//
// Phase 1 of offline support: the app shell and static assets are
// cached so installed users can open the app without a network, and
// pages already visited load from cache when the network fails. Data
// itself is NOT cached yet — a page that needs fresh data still needs
// the network, and the offline page below says so plainly.
//
// Safety rules, in order:
// - Auth and API traffic is NetworkOnly — a cached sign-in or a
//   cached server action would break login and sales in confusing
//   ways, so nothing under /api/ or /auth/ is ever stored.
// - Pages are NetworkFirst with cacheOnNavigation OFF (see the
//   SerwistProvider in the root layout): a page is only cached as a
//   side effect of a real network request, so a flaky connection
//   never shows yesterday's stock as if it were live.
// - Do NOT import `defaultCache` from "@serwist/turbopack/worker":
//   npm can resolve two copies of `serwist`, and the offline
//   fallback plugin then silently never attaches (the handlers fail
//   its instanceof check). Our own runtimeCaching below uses
//   strategies imported directly from "serwist" — one copy only.

import type {
  PrecacheEntry,
  RuntimeCaching,
  SerwistGlobalConfig,
} from "serwist";
import { NetworkFirst, NetworkOnly, Serwist, StaleWhileRevalidate } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const runtimeCaching: RuntimeCaching[] = [
  // Never cache authentication or API traffic.
  {
    handler: new NetworkOnly(),
    matcher: ({ sameOrigin, url }) =>
      sameOrigin &&
      (url.pathname.startsWith("/api/") ||
        url.pathname.startsWith("/auth/")),
  },
  // Static assets can be served from cache while revalidating.
  {
    handler: new StaleWhileRevalidate({ cacheName: "static-assets" }),
    matcher: /\.(?:js|css|png|jpg|jpeg|svg|webp|woff2?)$/i,
  },
  // Pages: try the network first, fall back to cache only on failure.
  {
    handler: new NetworkFirst({ cacheName: "pages" }),
    matcher: ({ sameOrigin, url }) =>
      sameOrigin && !url.pathname.startsWith("/api/"),
  },
];

const serwist = new Serwist({
  clientsClaim: true,
  skipWaiting: true,
  navigationPreload: true,
  precacheEntries: self.__SW_MANIFEST,
  runtimeCaching,
  fallbacks: {
    entries: [
      {
        matcher: ({ request }) => request.destination === "document",
        url: "/offline",
      },
    ],
  },
});

serwist.addEventListeners();

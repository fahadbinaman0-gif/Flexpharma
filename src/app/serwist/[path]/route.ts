// Serves the compiled service worker at /serwist/sw.js.
//
// With `cacheComponents: true` Next.js 16 removes the `dynamic`,
// `dynamicParams` and `revalidate` route segment configs that
// createSerwistRoute re-exports to make this route prerender — the
// route would go fully dynamic and esbuild would run on every
// request, inside a serverless function where esbuild (a
// devDependency) does not even exist. It builds fine and fails in
// production. The fix is to wrap the compile in `"use cache"` with
// cacheLife("max") so it runs once at build time. Verify after every
// Next.js upgrade: the build route table must print
// `● /serwist/sw.js` (prerendered), never `ƒ /serwist/[path]`.

import { createSerwistRoute } from "@serwist/turbopack";
import { cacheLife } from "next/cache";

const serwistRoute = createSerwistRoute({
  swSrc: "src/app/sw.ts",
  // On Linux @serwist/turbopack defaults to the WASM esbuild
  // (useNativeEsbuild prefaults to `platform === "win32"`), and
  // `esbuild-wasm` is not installed — the build then dies with
  // "Cannot find package 'esbuild-wasm'" while collecting page
  // data. The native `esbuild` package IS installed and loads
  // fine, so force it. The compile runs once at build time (the
  // "use cache" wrapper below), never in the deployed function.
  useNativeEsbuild: true,
  additionalPrecacheEntries: [{ url: "/offline", revision: "v1" }],
});

export const generateStaticParams = serwistRoute.generateStaticParams;

async function buildSerwistFile(path: string) {
  "use cache";
  cacheLife("max");

  const response = await serwistRoute.GET(
    new Request(`https://serwist.invalid/${path}`),
    { params: Promise.resolve({ path }) },
  );

  return {
    body: await response.text(),
    contentType: response.headers.get("Content-Type") ?? "text/plain",
  };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string }> },
) {
  const { path } = await context.params;

  const { body, contentType } = await buildSerwistFile(path);

  return new Response(body, {
    headers: { "Content-Type": contentType, "Service-Worker-Allowed": "/" },
  });
}

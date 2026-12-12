import { withSerwist } from "@serwist/turbopack";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Medicine import accepts files up to 5 MB through a Server
    // Action; the default 1 MB action body limit would refuse them.
    serverActions: { bodySizeLimit: "6mb" },
  },
  // pdfkit loads its standard fonts from its own package directory at
  // runtime; bundling it breaks that lookup (HTTP 500 on /i/[id]),
  // so it stays external to the server bundle.
  serverExternalPackages: ["pdfkit"],
  images: {
    // Profile photos live in the public "avatars" Supabase Storage
    // bucket (migration 0033) and are shown with next/image.
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/public/avatars/**",
      },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withSerwist(nextConfig);

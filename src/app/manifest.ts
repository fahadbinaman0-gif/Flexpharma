import type { MetadataRoute } from "next";

// Web App Manifest — served at /manifest.webmanifest. This is what
// lets a shopkeeper install Flexpharma on their phone home screen
// ("Add to Home Screen") and open it like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Flexpharma",
    short_name: "Flexpharma",
    description:
      "Pharmacy management for Bangladesh — inventory, POS, expiry and reports.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0d628f",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

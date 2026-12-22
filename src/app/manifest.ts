import type { MetadataRoute } from "next";

/** Web app manifest (LOGO-04). Icons come from `pnpm brand:build` (default logo option). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SD Mocktail & Event Management",
    short_name: "SD Mocktail",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF8F2",
    theme_color: "#123D32",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/lib/i18n/request.ts");

/**
 * Baseline security headers for every response (SEC-06).
 * The Content Security Policy is added in Phase 2 (panels, nonce-based) and
 * Phase 3 (public pages, no nonce) as decided in D-061.
 */
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  },
];

const nextConfig: NextConfig = {
  // Docker and other non-Vercel hosts build with BUILD_STANDALONE=1 (HOST-03).
  output: process.env.BUILD_STANDALONE === "1" ? "standalone" : undefined,
  // Next 16 Cache Components: "use cache", cacheTag, updateTag (D-060).
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  reactStrictMode: true,
  experimental: {
    // Two root layouts ([locale] and admin) need one 404 for unmatched URLs (D-077).
    globalNotFound: true,
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default withNextIntl(nextConfig);

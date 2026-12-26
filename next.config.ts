import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin({
  requestConfig: "./src/lib/i18n/request.ts",
  // The texts are taken apart during the build, so no page has to load the code that does it (D-242).
  experimental: { messages: { path: "./messages", format: "json", locales: ["en", "bn"], sourceLocale: "en", precompile: true } },
});

/**
 * One Content Security Policy for every page (D-099). Next.js prepares part of each page in advance,
 * and its docs say one-time script codes (nonces) cannot work with that, so inline scripts stay
 * allowed. What this stops: scripts, forms, frames and data going to or coming from other sites.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  // React needs eval in development only.
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://res.cloudinary.com",
  "media-src 'self' blob: https://res.cloudinary.com",
  "font-src 'self'",
  "connect-src 'self' https://api.cloudinary.com", // uploads go straight there
  // The map on the contact page and the owner's YouTube videos; both load only after a tap.
  "frame-src https://www.google.com https://www.youtube-nocookie.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

/** Security headers for every response (SEC-06). */
const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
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
  // `next dev` would write an AGENTS.md; this project keeps its instructions in CLAUDE.md.
  agentRules: false,
  poweredByHeader: false,
  reactStrictMode: true,
  experimental: {
    agentUpgrade: false,
    // Two root layouts ([locale] and admin) need one 404 for unmatched URLs (D-077).
    globalNotFound: true,
    // The styles (16 KB) come inside the page, so text does not wait for a second request (D-244).
    inlineCss: true,
    // Fewer, larger script files: each file costs a phone a request of its own (D-244).
    turbopackChunking: { minChunkSize: 60_000, requestCost: 400_000, firstPageLoadPriority: 0.8 },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default withNextIntl(nextConfig);

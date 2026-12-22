import createMiddleware from "next-intl/middleware";
import { routing } from "@/lib/i18n/routing";

/**
 * Request interception (Next 16 proxy, D-005).
 * Today: language routing for public, auth, customer and vendor pages (/en/…, /bn/…).
 * Phase 2 adds the nonce-based CSP for panels and cheap session-presence redirects (D-061).
 * This is never the only access check: every page and action checks the session itself (SEC-01).
 */
const intl = createMiddleware({
  ...routing,
  defaultLocale: process.env.DEFAULT_LOCALE === "bn" ? "bn" : routing.defaultLocale,
});

export default intl;

export const config = {
  // Everything except the owner panel, print pages, API routes, Next internals and files with an extension.
  matcher: ["/((?!api|admin|print|_next|_vercel|.*\\..*).*)"],
};

import { type NextRequest, NextResponse } from "next/server";
import createMiddleware from "next-intl/middleware";
import { isDevOnlyPath } from "@/lib/dev-only";
import { currentAppEnv } from "@/lib/env";
import { routing } from "@/lib/i18n/routing";

/**
 * Request interception (Next 16 proxy, D-005).
 * - Development-only pages (component gallery, brand preview) answer 404 when APP_ENV=production.
 *   This runs per request, so a page prerendered at build time can never leak (D-084).
 * - Language routing for public, auth, customer and vendor pages (/en/…, /bn/…). The owner panel
 *   (/admin) is English only and skips it.
 * Phase 2 adds the nonce-based CSP for panels and cheap session-presence redirects (D-061).
 * This is never the only access check: every page and action checks the session itself (SEC-01).
 */
const intl = createMiddleware({
  ...routing,
  defaultLocale: process.env.DEFAULT_LOCALE === "bn" ? "bn" : routing.defaultLocale,
});

/** A path no route serves, so the rewrite renders the normal 404 page with a 404 status. */
const NOT_FOUND_PATH = "/en/__not-available";

export default function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isDevOnlyPath(pathname) && currentAppEnv() === "production") {
    return NextResponse.rewrite(new URL(NOT_FOUND_PATH, request.url));
  }
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return NextResponse.next();
  return intl(request);
}

export const config = {
  // Everything except print pages, API routes, Next internals and files with an extension.
  matcher: ["/((?!api|print|_next|_vercel|.*\\..*).*)"],
};

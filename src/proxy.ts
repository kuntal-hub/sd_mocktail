import { NextRequest, NextResponse } from "next/server";
import createMiddleware from "next-intl/middleware";
import { hasSessionCookie, isSavingPlan, PATH_HEADER, signInPathFor } from "@/lib/auth/paths";
import { isDevOnlyPath } from "@/lib/dev-only";
import { currentAppEnv } from "@/lib/env";
import { routing } from "@/lib/i18n/routing";

/**
 * Request interception (Next 16 proxy, D-005).
 * - Development-only pages (component gallery, brand preview) answer 404 when APP_ENV=production.
 *   This runs per request, so a page prerendered at build time can never leak (D-084).
 * - Language routing for public, auth, customer and vendor pages (/en/…, /bn/…). The owner panel
 *   (/admin) is English only and skips it.
 * - Panel pages without a session cookie go straight to the right sign-in page (D-094).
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
  const signIn = isSavingPlan(pathname, request.method, request.headers) ? null : signInPathFor(pathname);
  if (signIn && !hasSessionCookie(request.cookies.getAll())) {
    return NextResponse.redirect(new URL(signIn, request.url));
  }
  // Always overwritten here, so a visitor cannot choose the value.
  const headers = new Headers(request.headers);
  headers.set(PATH_HEADER, pathname);
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return NextResponse.next({ request: { headers } });
  }
  return intl(new NextRequest(request, { headers }));
}

export const config = {
  // Everything except print pages, API routes, Next internals and files with an extension.
  matcher: ["/((?!api|print|_next|_vercel|.*\\..*).*)"],
};

import { homeAreaFor, type Role } from "@/core/permissions";
import type { Locale } from "@/lib/i18n/routing";

/**
 * Where to go after signing in: back to the page that asked for it, or the role's own home.
 * `next` comes from the address bar, so only a plain path inside the person's own area is accepted;
 * anything else (another site, another role's area) is ignored.
 */
export function landingPath(role: Role, locale: Locale, next?: unknown): string {
  const area = homeAreaFor(role);
  const home = role === "owner" ? "/admin" : `/${locale}/${area}`;
  if (typeof next !== "string" || !/^\/[A-Za-z0-9/_-]+$/.test(next) || next.includes("//")) return home;
  const inArea =
    role === "owner"
      ? next.startsWith("/admin/") && !/^\/admin\/(sign-in|two-factor)/.test(next)
      : new RegExp(`^/(en|bn)/${area}(/|$)`).test(next);
  return inArea ? next : home;
}

/** Set by the proxy on every page request: the address being opened. */
export const PATH_HEADER = "x-sd-path";

/** The session cookie, with the prefix browsers require on https (src/lib/auth/server.ts). */
export function hasSessionCookie(cookies: { name: string }[]): boolean {
  return cookies.some((c) => c.name === "sd.session_token" || c.name === "__Secure-sd.session_token");
}

/** The sign-in page for a panel address, coming back afterwards; null for pages anyone may open. */
export function signInPathFor(path: string): string | null {
  if (path === "/admin") return "/admin/sign-in";
  if (/^\/admin\/(sign-in|two-factor)(\/|$)/.test(path)) return null;
  if (path.startsWith("/admin/")) return `/admin/sign-in?next=${encodeURIComponent(path)}`;
  const panel = /^\/(en|bn)\/(account|vendor)(\/|$)/.exec(path);
  if (!panel) return null;
  return `/${panel[1]}/${panel[2] === "vendor" ? "vendor-login" : "login"}?next=${encodeURIComponent(path)}`;
}

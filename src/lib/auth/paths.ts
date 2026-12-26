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
      : new RegExp(`^/(en|bn)/${area}(/|$)`).test(next) || (role === "customer" && (BUILDER.test(next) || INVITE.test(next)));
  return inArea ? next : home;
}

/** The builders need no account, but saving does: people come back to theirs after signing in (D-049). */
const BUILDER = /^\/(en|bn)\/build\/(menu|catering|package|event|service|submitted)(\/|$)/;
/** An invitation to plan together: opened first, joined after signing in (§14.11). */
const INVITE = /^\/(en|bn)\/invite\/[A-Za-z0-9_-]{43}$/;
/** A saved plan does need one: it belongs to a customer. */
const SAVED_PLAN = /^\/(en|bn)\/build\/(menu|catering|package\/draft|event|service\/draft|submitted)\/([a-f0-9]{24}|SD-[A-Z0-9-]+)$/;

/**
 * A builder that saves by itself has to hear that the session ended, so it can keep the work and say so (BME-07).
 * Sent to the sign-in page instead, it would only see an answer it cannot read. The action checks the session itself.
 */
export const isSavingPlan = (path: string, method: string, headers: Headers): boolean =>
  method === "POST" && headers.has("next-action") && (SAVED_PLAN.test(path) || /^\/(en|bn)\/account\/budget\/[a-f0-9]{24}$/.test(path));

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
  const plan = SAVED_PLAN.exec(path);
  if (plan) return `/${plan[1]}/login?next=${encodeURIComponent(path)}`;
  const panel = /^\/(en|bn)\/(account|vendor)(\/|$)/.exec(path);
  if (!panel) return null;
  return `/${panel[1]}/${panel[2] === "vendor" ? "vendor-login" : "login"}?next=${encodeURIComponent(path)}`;
}

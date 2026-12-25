/**
 * Private links to something a person saved (MB-07, SEC-02): long random address, view only, with an
 * end date, and the person who made it can stop it at any time.
 */

/** `design` works now. Menus come in Phase 5, quotations in Phase 7, event plans in Phase 9. */
export const SHARE_KINDS = ["menu", "quotation", "event", "design"] as const;
export type ShareKind = (typeof SHARE_KINDS)[number];

export const SHARE_DAYS = [7, 30, 90] as const;
export type ShareDays = (typeof SHARE_DAYS)[number];
/** Working links at the same time for one saved thing. */
export const MAX_SHARE_LINKS = 10;

/** 32 random bytes in base64url. */
export const SHARE_TOKEN = /^[A-Za-z0-9_-]{43}$/;

export type ShareState = "active" | "expired" | "revoked";

export function shareState(link: { expiresAt: Date; revokedAt?: Date | null }, now: Date = new Date()): ShareState {
  if (link.revokedAt) return "revoked";
  return link.expiresAt.getTime() <= now.getTime() ? "expired" : "active";
}

/** Opens WhatsApp with the text ready; the person chooses there who gets it (§17.3). */
export const whatsappShareLink = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

/**
 * Browsers that load a page ahead of time and apps that fetch it to build a preview. They must never
 * count as someone opening the link (D-048).
 */
const PREVIEW_BOTS =
  /bot\b|crawler|spider|preview|whatsapp|facebookexternalhit|facebot|telegram|slack|discord|twitter|linkedin|skype|embedly|pinterest|google-read-aloud|headless.*lighthouse/i;

export function isRealVisit(headers: { get(name: string): string | null }): boolean {
  const purpose = `${headers.get("sec-purpose") ?? ""} ${headers.get("purpose") ?? ""} ${headers.get("x-purpose") ?? ""}`;
  if (/prefetch|prerender|preview/i.test(purpose)) return false;
  const agent = headers.get("user-agent");
  return Boolean(agent) && !PREVIEW_BOTS.test(agent!);
}

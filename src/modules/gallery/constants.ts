/** Gallery tags with fixed choices (GAL-02). Safe for the browser. */
export const BUDGET_RANGES = ["under-1l", "1-3l", "3-5l", "5-10l", "over-10l"] as const;
export type BudgetRange = (typeof BUDGET_RANGES)[number];
export const GUEST_RANGES = ["under-100", "100-250", "250-500", "over-500"] as const;
export type GuestRange = (typeof GUEST_RANGES)[number];

/** Owner panel names; visitors read `site.gallery.budget.*` and `site.gallery.guests.*`. */
export const BUDGET_LABELS: Record<BudgetRange, string> = {
  "under-1l": "Under ₹1 lakh",
  "1-3l": "₹1 to 3 lakh",
  "3-5l": "₹3 to 5 lakh",
  "5-10l": "₹5 to 10 lakh",
  "over-10l": "Over ₹10 lakh",
};
export const GUEST_LABELS: Record<GuestRange, string> = {
  "under-100": "Under 100 guests",
  "100-250": "100 to 250 guests",
  "250-500": "250 to 500 guests",
  "over-500": "Over 500 guests",
};

export const GALLERY_KINDS = ["image", "video", "youtube"] as const;
export type GalleryKind = (typeof GALLERY_KINDS)[number];

/** The 11-character id from any usual YouTube address, or null. */
export function youtubeId(address: string): string | null {
  if (!URL.canParse(address)) return null;
  const { hostname, pathname, searchParams } = new URL(address);
  const host = hostname.replace(/^(www|m)\./, "");
  const id =
    host === "youtu.be"
      ? pathname.slice(1)
      : host === "youtube.com" || host === "youtube-nocookie.com"
        ? (searchParams.get("v") ?? /^\/(?:shorts|embed|live)\/([^/]+)/.exec(pathname)?.[1] ?? "")
        : "";
  return /^[\w-]{11}$/.test(id) ? id : null;
}

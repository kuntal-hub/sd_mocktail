import type { Role } from "./permissions";

/**
 * What may be uploaded, by whom, and how large (SEC-07). A purpose is listed only once a screen uses
 * it. SVG is never accepted from people: it can carry scripts.
 */
export type UploadType = "application/pdf" | "image/jpeg" | "image/png" | "image/webp" | "video/mp4" | "video/webm";

interface PurposeRule {
  by: Role;
  visibility: "public" | "private";
  types: readonly UploadType[];
  maxBytes: number;
}

const MB = 1_000_000;

export const MEDIA_PURPOSES = {
  vendor_document: {
    by: "vendor",
    visibility: "private",
    types: ["application/pdf", "image/jpeg", "image/png"],
    maxBytes: 10 * MB,
  },
  /** Private until the owner approves it, and shown only through /api/photos, never by its own address. */
  vendor_portfolio: {
    by: "vendor",
    visibility: "private",
    types: ["image/jpeg", "image/png", "image/webp"],
    maxBytes: 4 * MB,
  },
  /** A vendor's photo of the work on the day (VEN-09): for that vendor and the owner, through /api/photos. */
  tracker_photo: {
    by: "vendor",
    visibility: "private",
    types: ["image/jpeg", "image/png", "image/webp"],
    maxBytes: 4 * MB,
  },
  /** The owner's photo of the event for its customer (TRK-02), through /api/photos. */
  event_photo: {
    by: "owner",
    visibility: "private",
    types: ["image/jpeg", "image/png", "image/webp"],
    maxBytes: 4 * MB,
  },
  /** Seen by the customer and by people with their private link, through /api/photos. */
  design_photo: {
    by: "customer",
    visibility: "private",
    types: ["image/jpeg", "image/png", "image/webp"],
    maxBytes: 4 * MB,
  },
  /** A customer's screenshot of a UPI payment (PAY-03): for that customer and the owner, through /api/photos. */
  payment_proof: {
    by: "customer",
    visibility: "private",
    types: ["image/jpeg", "image/png", "image/webp"],
    maxBytes: 4 * MB,
  },
  /** With a customer's review (REV-01): private until the owner approves the review, through /api/photos. */
  review_photo: {
    by: "customer",
    visibility: "private",
    types: ["image/jpeg", "image/png", "image/webp"],
    maxBytes: 4 * MB,
  },
  bill: {
    by: "owner",
    visibility: "private",
    types: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
    maxBytes: 10 * MB,
  },
  /** Pictures from the owner's phone: private originals, cleaned like `photo` below. */
  service: { by: "owner", visibility: "private", types: ["image/jpeg", "image/png", "image/webp"], maxBytes: 5 * MB },
  dish: { by: "owner", visibility: "private", types: ["image/jpeg", "image/png", "image/webp"], maxBytes: 5 * MB },
  package: { by: "owner", visibility: "private", types: ["image/jpeg", "image/png", "image/webp"], maxBytes: 5 * MB },
  logo: { by: "owner", visibility: "public", types: ["image/png", "image/webp", "image/jpeg"], maxBytes: 2 * MB },
  /** An original from the owner's phone or camera. Private, because it can carry the GPS position; the
   * website shows only the cleaned copies made from it, and then the original is deleted. */
  photo: { by: "owner", visibility: "private", types: ["image/jpeg", "image/png", "image/webp"], maxBytes: 25 * MB },
  video: { by: "owner", visibility: "public", types: ["video/mp4", "video/webm"], maxBytes: 100 * MB },
} as const satisfies Record<string, PurposeRule>;

export type MediaPurpose = keyof typeof MEDIA_PURPOSES;
export const MEDIA_PURPOSE_KEYS = Object.keys(MEDIA_PURPOSES) as MediaPurpose[];

export const EXTENSIONS: Record<UploadType, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "video/mp4": "mp4",
  "video/webm": "webm",
};

export function acceptsType(purpose: MediaPurpose, type: string): type is UploadType {
  return (MEDIA_PURPOSES[purpose].types as readonly string[]).includes(type);
}

/** The real type of a file from its first bytes, whatever its name or label says. */
export function sniffType(head: Uint8Array): UploadType | null {
  const at = (offset: number, ...bytes: number[]) => bytes.every((b, i) => head[offset + i] === b);
  if (at(0, 0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf"; // %PDF-
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp"; // RIFF…WEBP
  if (at(4, 0x66, 0x74, 0x79, 0x70)) return isHeif(head) ? null : "video/mp4"; // ....ftyp
  if (at(0, 0x1a, 0x45, 0xdf, 0xa3)) return "video/webm"; // EBML
  return null;
}

/** HEIC, HEIF and AVIF pictures share MP4's container; the brand after "ftyp" tells them apart. */
export function isHeif(head: Uint8Array): boolean {
  const brand = String.fromCharCode(...head.slice(8, 12));
  return ["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1", "avif", "avis"].includes(brand);
}

/** Kinds of vendor documents. Chosen from a list, so nobody types an identity number (VEN-02). */
export const DOCUMENT_KINDS = [
  "tradeLicence",
  "foodLicence",
  "gst",
  "identity",
  "insurance",
  "agreement",
  "other",
] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];
export const MAX_VENDOR_DOCUMENTS = 20;

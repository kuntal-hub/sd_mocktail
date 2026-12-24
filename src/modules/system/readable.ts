/** Turns what the audit log stores into words the owner can read. English only, like the panel. */

import { type Bp, formatBp, formatINR, type Paise } from "@/core/money";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const LANGUAGES: Record<string, string> = { en: "in English", bn: "in Bengali" };
const SHOWN_LENGTH = 200;

/** "settings.bookings_changed" → "Settings bookings changed"; "address.en" → "Address in English". */
export function plainWords(key: string): string {
  // The units are written with the value, and a picture is stored by its id.
  const parts = key.replace(/mediaAssetId$/, "picture").replace(/(\w)(Bp|Paise)$/, "$1").split(".");
  const last = LANGUAGES[parts.at(-1) ?? ""];
  if (last && parts.length > 1) parts[parts.length - 1] = last;
  const text = parts
    .join(" ")
    .replace(/([a-z])([A-Z])/g, (_, a: string, b: string) => `${a} ${b.toLowerCase()}`)
    .replace(/_+/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const isEmpty = (value: unknown) =>
  value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0);

function words(value: unknown, key = ""): string {
  if (isEmpty(value)) return "empty";
  if (key.endsWith("mediaAssetId")) return "uploaded picture";
  if (Number.isSafeInteger(value) && key.endsWith("Bp")) return formatBp(value as Bp);
  if (Number.isSafeInteger(value) && key.endsWith("Paise")) return formatINR(value as Paise);
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (Array.isArray(value)) return value.map((v) => words(v)).join("; ");
  if (typeof value !== "object") return String(value);
  const parts = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => !isEmpty(v) && v !== false)
    .map(([key, v]) => {
      if (key === "day" && typeof v === "number") return { first: true, text: DAYS[v] ?? String(v) };
      return { first: false, text: v === true ? key : `${plainWords(key).toLowerCase()} ${words(v, key)}` };
    });
  // The day goes first, whatever order it was stored in.
  return parts.length === 0 ? "empty" : [...parts.filter((p) => p.first), ...parts.filter((p) => !p.first)].map((p) => p.text).join(", ");
}

export interface ReadableChange {
  field: string;
  from: string;
  to: string;
}

/** Leaves out changes that read the same before and after, such as "not set" becoming "empty". */
export function readableChanges(changes: { field?: string | null; from?: unknown; to?: unknown }[]): ReadableChange[] {
  return changes.flatMap((c) => {
    const field = c.field ?? "";
    const from = words(c.from, field);
    let to = words(c.to, field);
    if (field.endsWith("mediaAssetId") && !isEmpty(c.from) && !isEmpty(c.to)) to = "another picture";
    if (from === to) return [];
    const short = (s: string) => (s.length > SHOWN_LENGTH ? `${s.slice(0, SHOWN_LENGTH)} …` : s);
    return [{ field: plainWords(field), from: short(from), to: short(to) }];
  });
}

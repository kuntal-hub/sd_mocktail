/**
 * Cleans text typed by people before it is stored (SEC-08). React escapes output, so this is about
 * keeping stored data tidy and free of markup and control characters, not about escaping.
 * Bengali is normalised to NFC and never split or altered otherwise.
 */

export interface CleanTextOptions {
  /** Maximum length in characters after cleaning (default 2000). */
  maxLength?: number;
  /** Keep line breaks (default false: everything on one line). */
  multiline?: boolean;
}

// C0 and C1 control characters except tab (\t), line feed (\n) and carriage return (\r);
// plus zero-width no-break space / BOM. ZWJ and ZWNJ are kept: Bengali needs them.
const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uFEFF]/g;
const TAG_RE = /<\/?[a-zA-Z][^<>]*>|<!--[\s\S]*?-->/g;

export function cleanText(input: string, options: CleanTextOptions = {}): string {
  const { maxLength = 2000, multiline = false } = options;
  let text = input.normalize("NFC").replace(CONTROL_RE, "").replace(TAG_RE, "");
  text = text.replace(/\r\n?/g, "\n");
  if (multiline) {
    text = text
      .split("\n")
      .map((line) => line.replace(/[ \t]+/g, " ").trim())
      .join("\n")
      .replace(/\n{3,}/g, "\n\n");
  } else {
    text = text.replace(/\s+/g, " ");
  }
  text = text.trim();
  if (text.length > maxLength) text = Array.from(text).slice(0, maxLength).join("").trimEnd();
  return text;
}

/** Lower-cased, accent-free, single-spaced form used for indexed prefix search (D-071). */
export function searchKey(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Digits only, for phone search: "+91 98300 12345" → "919830012345". */
export function digitsOnly(input: string): string {
  return input.replace(/\D/g, "");
}

/** Escapes a string for use inside a RegExp (prefix search). */
export function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

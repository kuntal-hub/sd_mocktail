/**
 * What customers, vendors and visitors must never receive (SEC-03, §7.4 "Customers never see…").
 * Used on returned data (`forbiddenIn`) and on raw responses and page source (`forbiddenInText`).
 *
 * Two nets: names of private fields, and values planted in the database for the test, which are
 * found even when a field was renamed on the way out.
 */
const FORBIDDEN_KEY = /cost|margin|profit|commission|partner|vendorRate|ownerNote|blockedReason/i;

export interface ForbiddenOptions {
  /** Private values stored for this test. */
  planted?: string[];
  /** Exact names this reader may see, e.g. a vendor's own `agreedCostPaise`. Say why beside it. */
  allow?: string[];
}

export function forbiddenIn(value: unknown, options: ForbiddenOptions = {}, path = ""): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => forbiddenIn(v, options, `${path}[${i}]`));
  if (value instanceof Map) return forbiddenIn(Object.fromEntries(value), options, path);
  if (typeof value === "object" && value !== null && !(value instanceof Date)) {
    return Object.entries(value).flatMap(([key, v]) => {
      const here = path ? `${path}.${key}` : key;
      const bad = FORBIDDEN_KEY.test(key) && !options.allow?.includes(key);
      return [...(bad ? [here] : []), ...forbiddenIn(v, options, here)];
    });
  }
  return (options.planted ?? []).filter((p) => String(value).includes(p)).map((p) => `${path}: "${p}"`);
}

/** Style names in the page source of Next.js itself. Our money fields always end in "Paise" or "Bp". */
const CSS_NAME = /^margin(Top|Right|Bottom|Left|Inline|Block)?$/;

/** Page source holds data as JSON inside strings, so the quotes around a name may be escaped. */
export function forbiddenInText(text: string, options: ForbiddenOptions = {}): string[] {
  const keys = [...text.matchAll(/\\*"([A-Za-z_][\w.]*)\\*"\s*:/g)].map((m) => m[1]!);
  const bad = keys.filter((key) => FORBIDDEN_KEY.test(key) && !CSS_NAME.test(key) && !options.allow?.includes(key));
  const planted = (options.planted ?? []).filter((p) => text.includes(p)).map((p) => `"${p}"`);
  return [...new Set([...bad, ...planted])];
}

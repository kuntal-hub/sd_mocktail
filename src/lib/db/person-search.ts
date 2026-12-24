import { digitsOnly, escapeRegExp, searchKey } from "@/lib/sanitize";

/**
 * One search box for name, phone and email in the owner's lists (D-071). Names match from the start
 * of any word, so a surname works too; phone numbers match with or without +91. Every field has an
 * index that starts with the business, so only that business's entries are looked at.
 */
export function personSearch(q: string, nameField: "nameLower" | "businessNameLower"): Record<string, unknown> {
  const text = searchKey(q);
  if (!text) return {};
  const word = escapeRegExp(text);
  const any: Record<string, unknown>[] = [
    { [nameField]: { $regex: `(^|\\s)${word}` } },
    { email: { $regex: `^${word}` } },
  ];
  const digits = digitsOnly(q);
  // "+91 98300…", "098300…" and "98300…" are the same number.
  if (digits.length >= 3) any.push({ phoneDigits: { $regex: `^(91)?${digits.replace(/^0/, "")}` } });
  return { $or: any };
}

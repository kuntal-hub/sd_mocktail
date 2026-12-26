import type { Locale } from "./routing";

/**
 * One JSON file per area in messages/<locale>/ (ARCHITECTURE §9).
 * Each file becomes a namespace: messages/en/common.json → t("common.…") or useTranslations("common").
 * Later phases add their area here (site, auth, account, vendor, builder, print, email).
 */
export const namespaces = ["common", "errors", "validation", "ui", "auth", "panel", "account", "vendor", "notifications", "legal", "email", "dev", "catalog", "pricing", "workflow", "builder", "packages", "share", "designs", "site", "enquiry", "quotation", "booking", "assignment", "event", "payment", "referral", "guests", "family", "reviews", "compare", "tasting", "studio"] as const;
export type Namespace = (typeof namespaces)[number];

type Messages = Record<Namespace, Record<string, unknown>>;

async function loadNamespace(locale: Locale, ns: Namespace): Promise<Record<string, unknown>> {
  const mod = (await import(`../../../messages/${locale}/${ns}.json`)) as {
    default: Record<string, unknown>;
  };
  return mod.default;
}

export async function loadMessages(locale: Locale): Promise<Messages> {
  const entries = await Promise.all(
    namespaces.map(async (ns) => [ns, await loadNamespace(locale, ns)] as const),
  );
  return Object.fromEntries(entries) as Messages;
}

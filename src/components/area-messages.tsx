import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import type * as React from "react";
import type { Namespace } from "@/lib/i18n/messages";

/** Texts every page's client components may need; the root layout provides them. */
export const BASE_MESSAGES = ["common", "ui", "errors", "validation"] as const satisfies readonly Namespace[];
/** Only read on the server; never sent to a browser. */
const SERVER_ONLY: readonly Namespace[] = ["email", "legal", "site", "dev"];

/**
 * Texts for the client components of one area. The public website sends only the few it uses, so its
 * pages stay small; the panels leave `only` out and get everything a browser may need.
 */
export async function AreaMessages({ only, children }: { only?: readonly Namespace[]; children: React.ReactNode }) {
  const all = await getMessages();
  const names = only ? [...BASE_MESSAGES, ...only] : (Object.keys(all) as Namespace[]).filter((name) => !SERVER_ONLY.includes(name));
  return <NextIntlClientProvider messages={Object.fromEntries(names.map((name) => [name, all[name]]))}>{children}</NextIntlClientProvider>;
}

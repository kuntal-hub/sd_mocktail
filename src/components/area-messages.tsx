import { type AbstractIntlMessages, NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import type * as React from "react";
import type { Namespace } from "@/lib/i18n/messages";
import { MergedMessages } from "./merged-messages";

/** Texts every page's client components may need; the root layout provides them. */
const BASE = ["common", "ui", "errors", "validation"] as const satisfies readonly Namespace[];
/** Only read on the server, or sent in small parts; never sent whole. */
const NOT_WHOLE: readonly Namespace[] = ["email", "legal", "site", "dev"];

/** Once, in the root layout. */
export async function BaseMessages({ children }: { children: React.ReactNode }) {
  const all = await getMessages();
  return <NextIntlClientProvider messages={Object.fromEntries(BASE.map((name) => [name, all[name]]))}>{children}</NextIntlClientProvider>;
}

/**
 * Texts for the client components of one area, on top of the base texts. The public website names only
 * the parts it uses ("enquiry", "site.gallery"), so its pages stay small; the panels leave `only` out
 * and get everything a browser may need.
 */
export async function AreaMessages({ only, children }: { only?: readonly string[]; children: React.ReactNode }) {
  const all = (await getMessages()) as unknown as AbstractIntlMessages;
  const names = only ?? Object.keys(all).filter((name) => !([...BASE, ...NOT_WHOLE] as string[]).includes(name));
  const picked: AbstractIntlMessages = {};
  for (const path of names) {
    const keys = path.split(".");
    const last = keys.pop()!;
    let from: AbstractIntlMessages = all;
    let to: AbstractIntlMessages = picked;
    for (const key of keys) {
      from = from[key] as AbstractIntlMessages;
      to = (to[key] ??= {}) as AbstractIntlMessages;
    }
    const texts = from[last];
    if (texts === undefined) throw new Error(`there are no texts called ${path}`);
    to[last] = texts;
  }
  return <MergedMessages messages={picked}>{children}</MergedMessages>;
}

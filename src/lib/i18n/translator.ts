import { createTranslator } from "next-intl";
import { loadMessages, type Namespace } from "./messages";
import type { Locale } from "./routing";

export type Translate = (key: string, values?: Record<string, string | number>) => string;

/** Translations outside a page: emails, notifications and scripts, in the recipient's language. */
export async function getTranslator(locale: Locale, namespace: Namespace): Promise<Translate> {
  const messages = (await loadMessages(locale)) as unknown as IntlMessagesLike;
  return createTranslator({
    locale,
    messages,
    namespace: namespace as string,
    timeZone: "Asia/Kolkata",
  }) as unknown as Translate;
}

interface IntlMessagesLike {
  [key: string]: string | IntlMessagesLike;
}

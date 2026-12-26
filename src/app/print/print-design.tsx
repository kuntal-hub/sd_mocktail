import "server-only";
import { Types } from "mongoose";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import type { DesignKind } from "@/core/designs";
import { getActor } from "@/lib/auth/guards";
import { requestInfo } from "@/lib/auth/request";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getBusinessContext } from "@/modules/business/queries";
import { findCustomerIdByUser } from "@/modules/customers/queries";
import { PrintSheet } from "@/modules/designs/components/print-sheet";
import { type Design, getOwnDesign, getSharedDesign } from "@/modules/designs/queries";
import { cardDictionary, lookOf, pageLanguage } from "@/modules/designs/texts";
import { findShare } from "@/modules/shares/queries";

/**
 * Who may print a card: its customer, and whoever holds a working private link to exactly this card.
 * Nobody else, the owner of the business included (§4.7). Everyone refused reads the same page.
 */
async function readable(id: Types.ObjectId, token: string | undefined): Promise<Design | null> {
  if (token !== undefined) {
    const { ip } = requestInfo(await headers());
    try {
      await enforceRateLimit("shareView", "ip", ip ?? "unknown");
    } catch {
      return null;
    }
    const business = await getBusinessContext();
    const share = await findShare(business, token);
    if (share?.kind !== "design" || !share.resourceId.equals(id)) return null;
    return (await getSharedDesign(business, id))?.design ?? null;
  }
  const actor = await getActor();
  if (actor?.role !== "customer") return null;
  const customerId = await findCustomerIdByUser(actor, actor.userId);
  return customerId ? getOwnDesign(actor, customerId, id) : null;
}

export async function PrintDesign({ kind, id, token }: { kind: DesignKind; id: string; token: string | string[] | undefined }) {
  await connection(); // never prepared ahead of a visit: links and sessions run out by the clock
  if (!/^[0-9a-f]{24}$/.test(id) || Array.isArray(token)) notFound();
  const design = await readable(new Types.ObjectId(id), token);
  if (design?.kind !== kind) notFound();
  const locale = pageLanguage(design.language);
  const [{ ui, common, errors, designs }, t, dictionary] = await Promise.all([
    getMessages({ locale }),
    getTranslations({ locale, namespace: "designs" }),
    cardDictionary(),
  ]);
  return (
    <NextIntlClientProvider locale={locale} messages={{ ui, common, errors, designs }}>
      <main id="main" lang={locale}>
        <h1 className="sr-only">{t(`kind.${kind}`)}</h1>
        <PrintSheet look={lookOf(design, dictionary, token)} />
      </main>
    </NextIntlClientProvider>
  );
}

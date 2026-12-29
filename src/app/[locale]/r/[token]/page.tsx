import type { Types } from "mongoose";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import type * as React from "react";
import { AreaMessages } from "@/components/area-messages";
import { BrandMark } from "@/components/brand/logo/brand-mark";
import { Button } from "@/components/ui/button";
import { LanguageSwitch } from "@/components/ui/language-switch";
import type { ShareKind } from "@/core/share";
import { requestInfo } from "@/lib/auth/request";
import type { BusinessContext } from "@/lib/db/scoped";
import { getTranslator } from "@/lib/i18n/translator";
import { enforceRateLimit } from "@/lib/rate-limit";
import { brandName, getBrand, getBusinessContext } from "@/modules/business/queries";
import { SharedDesign } from "@/modules/designs/components/shared-design";
import { designPrintPath } from "@/modules/designs/paths";
import { getSharedDesign } from "@/modules/designs/queries";
import { cardDictionary, lookOf } from "@/modules/designs/texts";
import { SharedEvent } from "@/modules/events/components/shared-event";
import { getSharedEvent } from "@/modules/events/queries";
import { GuestReplyPage } from "@/modules/guests/components/reply-page";
import { getReplyPage } from "@/modules/guests/queries";
import { SharedMenu } from "@/modules/menus/components/shared-menu";
import { getSharedMenu } from "@/modules/menus/queries";
import { QuotationSheet } from "@/modules/quotations/components/sheet";
import { quotationPrintPath } from "@/modules/quotations/paths";
import { getSentQuotation } from "@/modules/quotations/queries";
import { RecordOpened } from "@/modules/shares/components/record-opened";
import { findShare } from "@/modules/shares/queries";

export const instant = false;

/** Private: never in a search result, and the address is not passed on to other websites. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("share");
  return { title: t("viewTitle"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

type View = (ctx: BusinessContext, id: Types.ObjectId, token: string) => Promise<React.ReactNode | null>;

/**
 * What each kind of link shows; null when the thing itself is gone.
 */
const VIEWS: Record<ShareKind, View> = {
  async event(ctx, id) {
    const event = await getSharedEvent(ctx, id);
    return event && <SharedEvent event={event} />;
  },
  async menu(ctx, id) {
    const menu = await getSharedMenu(ctx, id);
    return menu && <SharedMenu menu={menu} />;
  },
  async design(ctx, id, token) {
    const shared = await getSharedDesign(ctx, id);
    if (!shared) return null;
    const { design } = shared;
    return <SharedDesign look={lookOf(design, await cardDictionary(), token)} printHref={designPrintPath(design.kind, design.id, token)} />;
  },
  async quotation(ctx, id, token) {
    const quotation = await getSentQuotation(ctx, id);
    if (!quotation) return null;
    const locale = (await getLocale()) === "bn" ? "bn" : "en";
    const [t, pricing, brand] = await Promise.all([getTranslator(locale, "quotation"), getTranslator(locale, "pricing"), getBrand(ctx)]);
    return (
      <div className="flex flex-col gap-4">
        <Button asChild variant="secondary" size="sm" className="self-end">
          <a href={quotationPrintPath(quotation.id, token)} target="_blank" rel="noreferrer">
            {t("print")}
          </a>
        </Button>
        <QuotationSheet quotation={quotation} locale={locale} t={t} pricing={pricing} logo={brand.logo} className="rounded-panel p-5 sm:p-10" />
      </div>
    );
  },
};

async function open(ctx: BusinessContext, token: string): Promise<React.ReactNode | null> {
  const { ip } = requestInfo(await headers());
  // Someone trying addresses reads the same words as for a link that has ended.
  const allowed = await enforceRateLimit("shareView", "ip", ip ?? "unknown").then(
    () => true,
    () => false,
  );
  if (!allowed) return null;
  const share = await findShare(ctx, token);
  if (share) return VIEWS[share.kind](ctx, share.resourceId, token);
  const reply = await getReplyPage(ctx, token); // the private link of a guest (§14.6)
  return reply && <GuestReplyPage key={token} token={token} page={reply} />;
}

export default async function SharedPage({ params }: PageProps<"/[locale]/r/[token]">) {
  await connection(); // whether a link still works depends on the moment of the visit
  const { token } = await params;
  const ctx = await getBusinessContext();
  const [t, locale, brand, view] = await Promise.all([getTranslations("share"), getLocale(), getBrand(ctx), open(ctx, token)]);
  const name = brandName(brand, locale === "bn" ? "bn" : "en");
  return (
    <div className="flex min-h-dvh flex-col bg-ivory-deep">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <BrandMark logo={brand.logo} surface="light" size={36} className="shrink-0" />
          <span className="min-w-0 font-display text-caption leading-tight text-forest sm:text-body">{name}</span>
        </div>
        <LanguageSwitch className="shrink-0 whitespace-nowrap" />
      </header>
      <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 pt-2 pb-16">
        {view ? (
          <AreaMessages only={["share", "designs", "guests.page", "guests.reply", "guests.errors"]}>
            <h1 className="sr-only">{t("viewTitle")}</h1>
            {view}
            <RecordOpened token={token} />
          </AreaMessages>
        ) : (
          <div className="mx-auto flex max-w-measure flex-col gap-2 py-16">
            <h1 className="font-display text-h2 text-forest">{t("gone.title")}</h1>
            <p>{t("gone.body")}</p>
          </div>
        )}
      </main>
    </div>
  );
}

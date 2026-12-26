import { Types } from "mongoose";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getActor } from "@/lib/auth/guards";
import { requestInfo } from "@/lib/auth/request";
import { getTranslator } from "@/lib/i18n/translator";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getBrand, getBusinessContext } from "@/modules/business/queries";
import { findCustomerIdByUser } from "@/modules/customers/queries";
import { PrintButton } from "@/modules/quotations/components/print-button";
import { QuotationSheet } from "@/modules/quotations/components/sheet";
import { type CustomerQuotation, getSentQuotation } from "@/modules/quotations/queries";
import { findShare } from "@/modules/shares/queries";
import "./quotation-print.css";

export const instant = false;
/** Browsers offer this as the name of the PDF. */
export const metadata: Metadata = { title: "Quotation" };

/** The customer whose quotation it is, the owner, and whoever holds a working link to exactly this one. */
async function readable(id: Types.ObjectId, token: string | undefined): Promise<CustomerQuotation | null> {
  if (token !== undefined) {
    const { ip } = requestInfo(await headers());
    try {
      await enforceRateLimit("shareView", "ip", ip ?? "unknown");
    } catch {
      return null;
    }
    const business = await getBusinessContext();
    const share = await findShare(business, token);
    return share?.kind === "quotation" && share.resourceId.equals(id) ? getSentQuotation(business, id) : null;
  }
  const actor = await getActor();
  if (actor?.role === "owner") return getSentQuotation(actor, id);
  if (actor?.role !== "customer") return null;
  const customerId = await findCustomerIdByUser(actor, actor.userId);
  return customerId ? getSentQuotation({ businessId: actor.businessId, customerId }, id) : null;
}

/** QT-06: the quotation on paper, in the customer's language; `?lang=` shows the other one (D-044). */
export default async function PrintQuotationPage({ params, searchParams }: PageProps<"/print/quotation/[revisionId]">) {
  const [{ revisionId }, { t: token, lang }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f]{24}$/.test(revisionId) || Array.isArray(token)) notFound();
  const quotation = await readable(new Types.ObjectId(revisionId), token);
  if (!quotation) notFound();
  const locale = lang === "en" || lang === "bn" ? lang : quotation.locale;
  const [t, pricing, brand] = await Promise.all([getTranslator(locale, "quotation"), getTranslator(locale, "pricing"), getBusinessContext().then(getBrand)]);
  return (
    <main id="main" lang={locale} className="quotation-paper mx-auto w-full max-w-4xl px-4 pb-12">
      <h1 className="sr-only">{`${t("title")} ${quotation.number}`}</h1>
      <div className="print-tools flex flex-wrap items-center gap-x-4 gap-y-2 py-5">
        <PrintButton label={t("print")} />
        <p className="text-small text-charcoal-muted">{t("printHint")}</p>
      </div>
      <QuotationSheet quotation={quotation} locale={locale} t={t} pricing={pricing} logo={brand.logo} className="p-6 shadow-float sm:p-12" />
    </main>
  );
}

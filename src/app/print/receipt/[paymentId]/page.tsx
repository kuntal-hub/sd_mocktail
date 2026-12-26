import { Types } from "mongoose";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getActor } from "@/lib/auth/guards";
import { getTranslator } from "@/lib/i18n/translator";
import { getBrand } from "@/modules/business/queries";
import { findCustomerIdByUser } from "@/modules/customers/queries";
import { ReceiptSheet } from "@/modules/payments/components/receipt-sheet";
import { getReceipt, type Receipt } from "@/modules/payments/queries";
import { PrintButton } from "@/modules/quotations/components/print-button";
import "../../quotation/[revisionId]/quotation-print.css";

export const instant = false;
/** Browsers offer this as the name of the PDF. */
export const metadata: Metadata = { title: "Receipt" };

/** The owner, and the customer who paid. Everyone else gets "not found". */
async function readable(id: Types.ObjectId): Promise<Receipt | null> {
  const actor = await getActor();
  if (actor?.role === "owner") return getReceipt(actor, id);
  if (actor?.role !== "customer") return null;
  const customerId = await findCustomerIdByUser(actor, actor.userId);
  return customerId ? getReceipt({ businessId: actor.businessId, customerId }, id) : null;
}

/** PAY-05: a receipt for a payment the owner has verified, in the customer's language; `?lang=` shows the other one (D-044). */
export default async function PrintReceiptPage({ params, searchParams }: PageProps<"/print/receipt/[paymentId]">) {
  const [{ paymentId }, { lang }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f]{24}$/.test(paymentId)) notFound();
  const receipt = await readable(new Types.ObjectId(paymentId));
  if (!receipt) notFound();
  const locale = lang === "en" || lang === "bn" ? lang : receipt.locale;
  const actor = await getActor();
  const [t, brand] = await Promise.all([getTranslator(locale, "payment"), getBrand(actor!)]);
  return (
    <main id="main" lang={locale} className="quotation-paper mx-auto w-full max-w-3xl px-4 pb-12">
      <h1 className="sr-only">{`${t("receipt.title")} ${receipt.number}`}</h1>
      <div className="print-tools flex flex-wrap items-center gap-x-4 gap-y-2 py-5">
        <PrintButton label={t("receipt.print")} />
        <p className="text-small text-charcoal-muted">{t("receipt.printHint")}</p>
      </div>
      <ReceiptSheet receipt={receipt} locale={locale} t={t} logo={brand.logo} />
    </main>
  );
}

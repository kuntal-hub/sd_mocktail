import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import type { ShareLinkItem } from "@/modules/shares/queries";
import { QuotationShare } from "../quotation-share";

/** The share panel needs a few texts that the owner panel does not carry otherwise. */
export async function OwnerShare(props: { revisionId: string; number: string; business: string; links: ShareLinkItem[] }) {
  const { ui, common, errors, validation, share, quotation } = await getMessages({ locale: "en" });
  return (
    <NextIntlClientProvider locale="en" messages={{ ui, common, errors, validation, share, quotation: { whatsapp: quotation.whatsapp } }}>
      <QuotationShare {...props} />
    </NextIntlClientProvider>
  );
}

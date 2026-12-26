"use client";

import { useTranslations } from "next-intl";
import { SharePanel } from "@/modules/shares/components/share-panel";
import type { ShareLinkItem } from "@/modules/shares/queries";
import { shareQuotationAction } from "../actions";

/** A private link to one sent quotation, for the customer or the owner (QT-06). */
export function QuotationShare({ revisionId, number, business, links }: { revisionId: string; number: string; business: string; links: ShareLinkItem[] }) {
  const t = useTranslations("quotation");
  return (
    <SharePanel links={links} create={(days) => shareQuotationAction({ revisionId, days })} message={(url) => t("whatsapp", { number, business, url })} />
  );
}

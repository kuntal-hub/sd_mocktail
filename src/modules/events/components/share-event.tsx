"use client";

import { useTranslations } from "next-intl";
import { SharePanel } from "@/modules/shares/components/share-panel";
import type { ShareLinkItem } from "@/modules/shares/queries";
import { sharePlanAction } from "../actions";

export function ShareEvent({ id, links }: { id: string; links: ShareLinkItem[] }) {
  const t = useTranslations("event.share");
  return <SharePanel links={links} create={(days) => sharePlanAction(id, days)} message={(url) => t("message", { url })} />;
}
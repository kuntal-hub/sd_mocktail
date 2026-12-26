"use client";

import { useTranslations } from "next-intl";
import { SharePanel } from "@/modules/shares/components/share-panel";
import type { ShareLinkItem } from "@/modules/shares/queries";
import { shareMenuAction } from "../actions";

export function ShareMenu({ id, links }: { id: string; links: ShareLinkItem[] }) {
  const t = useTranslations("builder.share");
  return <SharePanel links={links} create={(days) => shareMenuAction(id, days)} message={(url) => t("message", { url })} />;
}

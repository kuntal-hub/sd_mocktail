import { useTranslations } from "next-intl";
import { formatINR } from "@/core/money";

/** What a tasting costs, and whether it comes off the final bill. */
export function Charge({ chargePaise, deducted }: { chargePaise: number | null; deducted: boolean }) {
  const t = useTranslations("tasting.charge");
  if (chargePaise === null) return t("unknown");
  if (chargePaise === 0) return t("free");
  return `${t("amount", { amount: formatINR(chargePaise) })} ${t(deducted ? "deducted" : "extra")}`;
}

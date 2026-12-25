import { useTranslations } from "next-intl";
import { PriceDisplay } from "@/components/ui/price/price-display";
import type { PublicService } from "../dto";

/**
 * "From ₹500 per hour", or "Price on Request" while the service has no price. Works in server and
 * client components; pages need no change when the owner adds prices.
 */
export function FromPrice({
  service,
  size = "sm",
}: {
  service: Pick<PublicService, "fromPrice" | "fromPriceUnit">;
  size?: "sm" | "md";
}) {
  const t = useTranslations("catalog.unit");
  const { fromPrice, fromPriceUnit } = service;
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
      <PriceDisplay price={fromPrice} framing="from" size={size} />
      {fromPrice.status !== "ON_REQUEST" && fromPriceUnit !== "FIXED" ? (
        <span className="text-small text-charcoal-muted">{t(fromPriceUnit)}</span>
      ) : null}
    </span>
  );
}

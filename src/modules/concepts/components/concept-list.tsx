import { useLocale, useTranslations } from "next-intl";
import { formatDate } from "@/core/dates";
import { Link } from "@/lib/i18n/navigation";
import type { ConceptRow } from "../queries";
import { PaletteStrip } from "./fields";

/** The looks a customer has kept. */
export function ConceptList({ items }: { items: ConceptRow[] }) {
  const t = useTranslations("studio");
  const locale = useLocale() === "bn" ? "bn" : "en";
  return (
    <ul className="max-w-3xl divide-y divide-line border-y border-line">
      {items.map((x) => (
        <li key={x.id}>
          <Link href={`/account/design-studio/${x.id}`} prefetch={false} aria-label={t("openNamed", { name: x.name })} className="group flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <PaletteStrip colours={x.colours} />
            <span className="min-w-0 flex-1 basis-48">
              <span className="block font-medium wrap-anywhere text-forest group-hover:underline group-hover:underline-offset-4">{x.name}</span>
              <span className="block text-small text-charcoal-muted">
                {x.source === "assisted" ? `${t("look.label")} · ` : ""}
                {t("changed", { date: formatDate(new Date(x.updatedAt), locale) })}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

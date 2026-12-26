import { getTranslations } from "next-intl/server";
import { PriceDisplay, type PriceView } from "@/components/ui/price/price-display";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { cn } from "@/lib/utils";
import type { PublicPackage } from "@/modules/packages/queries";
import { SitePicture } from "./site-picture";

/** Without the names of what is on request: the page of the package says more. */
export const packagePrice = ({ status, totalPaise }: PublicPackage["price"]): PriceView =>
  status === "ON_REQUEST" || totalPaise === null ? { status: "ON_REQUEST" } : status === "PRICED" ? { status, total: totalPaise } : { status, total: totalPaise, onRequest: [] };

/** Dishes named in a list before "and 9 more". */
const NAMED = 6;

/**
 * A package as a line of a menu card: the name, a row of gold dots, the price, and under it what is
 * served. A photo stands beside it only when the owner has added one.
 */
export async function PackageRow({ pkg, locale, level = 2 }: { pkg: PublicPackage; locale: Locale; level?: 2 | 3 }) {
  const t = await getTranslations("site.packages");
  const Heading = level === 2 ? "h2" : "h3";
  const picture = pkg.images[0];
  const served = pkg.menu.flatMap((s) => s.places.map((place) => place[0]![locale]));
  const more = served.length - NAMED;
  const facts = [
    t("forGuests", { count: pkg.guests }),
    ...(pkg.dishes > 0 ? [t("dishes", { count: pkg.dishes })] : []),
    ...(pkg.cateringOnly ? [t("cateringOnly")] : pkg.services.map((s) => s.name[locale])),
  ];
  return (
    <article className={cn("group/row relative grid gap-x-8 gap-y-5 py-8 lg:gap-x-12 lg:py-10", picture && "sm:grid-cols-[14rem_1fr] lg:grid-cols-[18rem_1fr]")}>
      {picture ? (
        <SitePicture picture={picture} alt="" sizes="(min-width: 1024px) 18rem, (min-width: 640px) 14rem, 100vw" className="aspect-4/3 rounded-crisp" imgClassName="size-full object-cover" />
      ) : null}
      <div className="min-w-0">
        <div className="flex flex-col gap-x-3 gap-y-1 sm:flex-row sm:items-baseline">
          <Heading className="font-display text-h3 text-forest">
            <Link href={`/packages/${pkg.slug}`} className="underline-offset-4 after:absolute after:inset-0 group-hover/row:underline">
              {pkg.name[locale]}
            </Link>
          </Heading>
          <span className="hidden min-w-8 flex-1 border-b-2 border-dotted border-gold sm:block" aria-hidden="true" />
          <PriceDisplay price={packagePrice(pkg.price)} className="shrink-0" />
        </div>
        {pkg.description[locale] ? <p className="mt-2 line-clamp-3 max-w-measure">{pkg.description[locale]}</p> : null}
        {served.length > 0 ? (
          <p className="mt-3 max-w-measure text-charcoal-muted">
            {served.slice(0, NAMED).join(", ")}
            {more > 0 ? ` ${t("more", { count: more })}` : null}
          </p>
        ) : null}
        <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-small font-medium text-forest">
          {facts.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      </div>
    </article>
  );
}

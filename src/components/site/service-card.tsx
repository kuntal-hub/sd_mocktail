import { StageStill } from "@/components/site/landing/stage-still";
import type { ServiceKey } from "@/core/service-types";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { cn } from "@/lib/utils";
import { FromPrice } from "@/modules/catalog/components/from-price";
import type { PublicService } from "@/modules/catalog/dto";
import { UrlPicture } from "./site-picture";
import { serviceCast } from "./stage/cast";

/** One bookable service with its picture, starting price and link. */
export function ServiceCard({
  service,
  art,
  locale,
  large = false,
}: {
  service: PublicService;
  /** drawn object of its category, used while there is no photo */
  art: ServiceKey | null;
  locale: Locale;
  large?: boolean;
}) {
  return (
    <article className={cn("group/card relative flex h-full flex-col", large && "lg:min-h-full")}>
      <div className={cn("relative overflow-hidden rounded-panel bg-forest", large ? "aspect-4/3 lg:aspect-auto lg:min-h-80 lg:flex-1" : "aspect-16/10")}>
        {service.imageUrl ? (
          <UrlPicture src={service.imageUrl} className="absolute inset-0 size-full object-cover transition-transform duration-(--dur-panel) ease-out group-hover/card:scale-[1.02]" />
        ) : (
          <StageStill
            name={serviceCast(service.slug, art)}
            sizes={large ? "(min-width: 1024px) 50vw, 100vw" : "(min-width: 1024px) 25vw, 50vw"}
            className="absolute inset-0 m-auto size-full p-3 transition-transform duration-(--dur-panel) ease-out scale-[1.22] group-hover/card:scale-[1.3]"
          />
        )}
      </div>
      <h3 className={cn("mt-4 font-display text-forest", large ? "text-h3" : "text-h4")}>
        <Link href={`/services/${service.category.slug}/${service.slug}`} className="underline-offset-4 after:absolute after:inset-0 hover:underline">
          {service.name[locale]}
        </Link>
      </h3>
      {service.description[locale] ? <p className="mt-1 line-clamp-3 text-charcoal-muted">{service.description[locale]}</p> : null}
      <p className="mt-2">
        <FromPrice service={service} />
      </p>
    </article>
  );
}

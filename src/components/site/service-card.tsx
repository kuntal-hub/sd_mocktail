import type * as React from "react";
import { ServiceIllustration } from "@/components/brand/illustrations";
import type { ServiceKey } from "@/core/service-types";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { cn } from "@/lib/utils";
import { FromPrice } from "@/modules/catalog/components/from-price";
import type { PublicService } from "@/modules/catalog/dto";
import { PictureNote, UrlPicture } from "./site-picture";

/** One bookable service with its picture, starting price and link. */
export function ServiceCard({
  service,
  art,
  note,
  locale,
  large = false,
  still,
}: {
  service: PublicService;
  /** drawing of its category, used while there is no photo */
  art: ServiceKey | null;
  /** "Illustration" on a large drawing. In a list of small ones, one DrawingsNote under the list says it once. */
  note?: string;
  locale: Locale;
  large?: boolean;
  /** drawn picture of the 3D object, in place of the line drawing (landing page) */
  still?: React.ReactNode;
}) {
  return (
    <article className={cn("group/card relative flex h-full flex-col", large && "lg:min-h-full")}>
      <div className={cn("relative overflow-hidden rounded-panel bg-ivory-deep text-forest", large ? "aspect-4/3 lg:aspect-auto lg:min-h-80 lg:flex-1" : "aspect-16/10")}>
        {service.imageUrl ? (
          <UrlPicture src={service.imageUrl} className="absolute inset-0 size-full object-cover transition-transform duration-(--dur-panel) ease-out group-hover/card:scale-[1.02]" />
        ) : still ? (
          still
        ) : art ? (
          <>
            <ServiceIllustration kind={art} className="absolute inset-0 m-auto h-4/5 w-4/5" />
            {note ? <PictureNote>{note}</PictureNote> : null}
          </>
        ) : null}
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

import { StageStill } from "@/components/site/landing/stage-still";
import { UrlPicture } from "@/components/site/site-picture";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import type { PublicCategory } from "../dto";

/** The kinds of service as a list with pictures: on the website and in the customer panel (D-041). */
export function CategoryRows({ categories, locale, hrefOf }: { categories: PublicCategory[]; locale: Locale; hrefOf: (category: PublicCategory) => string }) {
  return (
    <ul className="grid border-t border-line lg:grid-cols-2 lg:gap-x-16">
      {categories.map((c) => (
        <li key={c.id} className="rise border-b border-line">
          <article className="group/line relative grid grid-cols-[8.5rem_1fr] gap-x-4 py-5 sm:grid-cols-[12rem_1fr] sm:gap-x-8 sm:py-6">
            <div className="relative flex row-span-2 aspect-5/4 items-center sm:aspect-16/10 justify-center self-start overflow-hidden rounded-panel bg-forest">
              {c.imageUrl ? (
                <UrlPicture src={c.imageUrl} className="size-full object-cover" />
              ) : (
                <StageStill name={c.illustrationKey ?? "custom"} sizes="12rem" className="size-full scale-125 p-1.5 transition-transform duration-500 ease-out group-hover/line:scale-[1.35]" />
              )}
            </div>
            <h2 className="font-display self-end text-h4 text-forest sm:text-h3">
              <Link href={hrefOf(c)} className="underline-offset-8 after:absolute after:inset-0 group-hover/line:underline">
                {c.name[locale]}
              </Link>
            </h2>
            {c.summary[locale] ? <p className="col-start-2 mt-1 text-charcoal-muted">{c.summary[locale]}</p> : null}
          </article>
        </li>
      ))}
    </ul>
  );
}
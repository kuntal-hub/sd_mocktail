import Form from "next/form";
import { getTranslations } from "next-intl/server";
import { PackageRow } from "@/components/site/package-row";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import type { BusinessContext } from "@/lib/db/scoped";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { listEventTypes } from "@/modules/catalog/queries";
import { PACKAGE_CATEGORIES } from "../constants";
import { budgetOf, matches, PACKAGE_BUDGETS, readFilter } from "../filter";
import { listPublicPackages } from "../queries";

const FIELD = "h-11 w-full rounded-crisp border border-line-strong bg-white px-3 font-normal";

/** The packages on offer, with filters in the address (PUB-06): on the website and in the customer panel (D-041). `path` is the page's own address. */
export async function PackageFinder({ ctx, query, locale, path }: { ctx: BusinessContext; query: Parameters<typeof readFilter>[0]; locale: Locale; path: string }) {
  const now = readFilter(query);
  const [t, budgets, all, eventTypes] = await Promise.all([
    getTranslations("site.packages"),
    getTranslations("site.gallery.budget"),
    listPublicPackages(ctx),
    listEventTypes(ctx),
  ]);
  const items = all.filter((p) => matches(p, now));
  // Only choices that lead to a package.
  const lists = [
    {
      name: "event" as const,
      label: t("event"),
      options: eventTypes.filter((e) => all.some((p) => p.eventTypes.length === 0 || p.eventTypes.some((x) => x.id === e.id))).map((e) => ({ value: e.slug, label: e.name[locale] })),
    },
    {
      name: "category" as const,
      label: t("category"),
      options: PACKAGE_CATEGORIES.filter((c) => all.some((p) => p.category === c)).map((value) => ({ value: value as string, label: t(`categories.${value}`) })),
    },
    {
      name: "budget" as const,
      label: t("budget"),
      options: PACKAGE_BUDGETS.filter((b) => all.some((p) => budgetOf(p.price) === b)).map((value) => ({
        value: value as string,
        label: value === "on-request" ? t("onRequest") : budgets(value),
      })),
    },
  ].filter((f) => f.options.length > 1 || now[f.name]);
  const filtered = Boolean(now.event || now.category || now.guests || now.budget);
  return all.length === 0 ? (
      <EmptyState
        title={t("empty")}
        description={t("emptyBody")}
        action={
          <Button asChild variant="secondary">
            <Link href="/build/menu">{t("planMenu")}</Link>
          </Button>
        }
      />
    ) : (
      <>
        {all.length > 1 || filtered ? (
          <Form action={`/${locale}${path}`} aria-label={t("filters")} className="grid grid-cols-2 items-end gap-3 lg:flex">
            {lists.map((f) => (
              <label key={f.name} className="flex min-w-0 flex-col gap-1.5 font-medium lg:w-48">
                {f.label}
                <select name={f.name} defaultValue={now[f.name]} key={now[f.name]} className={FIELD}>
                  <option value="">{t("any")}</option>
                  {f.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <label className="flex min-w-0 flex-col gap-1.5 font-medium lg:w-40">
              {t("guests")}
              <input name="guests" inputMode="numeric" autoComplete="off" maxLength={6} defaultValue={now.guests || ""} key={now.guests} className={`${FIELD} tabular-nums`} />
            </label>
            <Button type="submit" variant="secondary" className="max-lg:col-span-2">
              {t("apply")}
            </Button>
          </Form>
        ) : null}
        <p className="mt-6 flex flex-wrap items-center gap-x-6 text-charcoal-muted">
          <span role="status">{t("count", { count: items.length })}</span>
          {filtered ? (
            <Link href={path} className="inline-flex min-h-11 items-center text-forest underline underline-offset-4">
              {t("clear")}
            </Link>
          ) : null}
        </p>
        {items.length === 0 ? (
          <EmptyState className="mt-6" title={t("none")} description={t("noneBody")} />
        ) : (
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {items.map((p) => (
              <li key={p.id}>
                <PackageRow pkg={p} locale={locale} />
              </li>
            ))}
          </ul>
        )}
        <p className="mt-8 max-w-measure text-charcoal-muted">{t("note")}</p>
      </>
    );
}

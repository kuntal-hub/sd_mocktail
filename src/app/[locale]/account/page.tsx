import { ChevronRightIcon } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import type * as React from "react";
import { PanelSection } from "@/components/panel/section";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { formatDateTime } from "@/core/dates";
import { formatINR } from "@/core/money";
import { customerPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { BookingList } from "@/modules/bookings/components/booking-list";
import { getMyOverview } from "@/modules/bookings/overview";
import { PlanList } from "@/modules/events/components/plan-list";
import { listPlanDrafts } from "@/modules/events/queries";
import { WaitingDrafts } from "@/modules/menus/components/waiting-drafts";
import { listSavedMenus } from "@/modules/menus/queries";
import { listNotifications } from "@/modules/notifications/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("panel.account");
  return { title: t("home") };
}

/** The customer's start page (CUS-04): what comes next for them. Someone new sees how to begin, not a page of zeros. */
export default async function AccountHomePage() {
  const customer = await customerPage();
  const locale = (await getLocale()) === "bn" ? "bn" : "en";
  const [t, d, b, overview, plans, menus, news] = await Promise.all([
    getTranslations("panel"),
    getTranslations("account.dashboard"),
    getTranslations("booking"),
    getMyOverview(customer),
    listPlanDrafts(customer),
    listSavedMenus(customer),
    listNotifications({ ...customer, locale }, 1),
  ]);
  const { all, upcoming, waiting, confirmed, money } = overview;
  const isNew = all.length === 0 && plans.length === 0 && menus.length === 0;
  // Upcoming events have their own list; the second one shows what else is going on.
  const others = all.filter((x) => !upcoming.includes(x)).slice(0, 5);
  return (
    <>
      <PageHeader title={t("greeting", { name: customer.name })} description={isNew ? d("newLead") : t("account.lead")} />
      <WaitingDrafts />
      {isNew ? (
        <Start d={d} />
      ) : (
        <>
          {all.length > 0 ? (
            <dl className="mb-8 grid grid-cols-3 gap-3 rounded-panel border border-line bg-white p-4 sm:gap-6 sm:p-6">
              <Figure label={d("bookings")} value={String(all.length)} />
              <Figure label={d("waiting")} value={String(waiting)} />
              <Figure label={d("confirmed")} value={String(confirmed)} />
            </dl>
          ) : null}
          {upcoming.length > 0 ? (
            <Part title={d("upcoming")}>
              <BookingList items={upcoming} locale={locale} />
            </Part>
          ) : null}
          {money ? (
            <Part title={d("payments")} note={d("paymentsNote")}>
              <dl className="grid gap-4 rounded-panel border border-line bg-white p-4 sm:grid-cols-3 sm:gap-6 sm:p-6">
                <Figure label={d("agreed")} value={formatINR(money.agreedPaise)} />
                <Figure label={d("paid")} value={formatINR(money.paidPaise)} />
                <Figure label={d("due")} value={formatINR(money.duePaise)} />
              </dl>
            </Part>
          ) : null}
          {others.length > 0 ? (
            <Part title={b("homeTitle")} more={{ href: "/account/bookings", label: b("all") }}>
              <BookingList items={others} locale={locale} />
            </Part>
          ) : null}
          {news.items.length > 0 ? (
            <Part title={d("news")} more={{ href: "/account/notifications", label: d("allNews") }}>
              <ul className="divide-y divide-line border-y border-line">
                {news.items.slice(0, 3).map((n) => (
                  <li key={n.id} className="py-3">
                    <p className={n.read ? "text-forest" : "font-medium text-forest"}>{n.title}</p>
                    <p className="line-clamp-2 wrap-anywhere">{n.body}</p>
                    <time dateTime={n.at} className="text-small text-charcoal-muted">
                      {formatDateTime(new Date(n.at), locale)}
                    </time>
                  </li>
                ))}
              </ul>
            </Part>
          ) : null}
          {plans.length > 0 ? (
            <Part title={d("plans")} more={{ href: "/account/events", label: d("allPlans") }}>
              <PlanList plans={plans.slice(0, 2)} />
            </Part>
          ) : null}
          <div className="grid gap-4 md:grid-cols-2">
            <Choice href="/build/event" title={d("planEvent")} body={d("planEventBody")} />
            <Choice href="/account/menus" title={d("menus", { count: menus.length })} body={t("account.planMenuBody")} />
          </div>
        </>
      )}
    </>
  );
}

type T = Awaited<ReturnType<typeof getTranslations<"account.dashboard">>>;

/** The first visit: one clear way to begin, and the smaller ones under it. */
function Start({ d }: { d: T }) {
  return (
    <>
      <section className="surface-forest mb-6 flex flex-col gap-5 rounded-panel p-6 sm:p-8">
        <div>
          <h2 className="font-display text-h2">{d("planEvent")}</h2>
          <p className="mt-2 max-w-measure text-ivory/85">{d("planEventBody")}</p>
        </div>
        <Button asChild size="lg" className="self-start">
          <Link href="/build/event">{d("start")}</Link>
        </Button>
      </section>
      <PanelSection title={d("other")}>
        <ul className="divide-y divide-line border-y border-line">
          {(
            [
              ["/account/services", "oneService"],
              ["/build/catering", "catering"],
              ["/account/packages", "packages"],
              ["/build/menu", "menu"],
              ["/account/design-studio", "studio"],
              ["/account/gallery", "gallery"],
            ] as const
          ).map(([href, key]) => (
            <li key={key}>
              <Link href={href} className="group flex min-h-14 items-center gap-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-forest group-hover:underline group-hover:underline-offset-4">{d(`ways.${key}.title`)}</span>
                  <span className="block text-charcoal-muted">{d(`ways.${key}.body`)}</span>
                </span>
                <ChevronRightIcon className="size-5 shrink-0 text-charcoal-muted" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </PanelSection>
    </>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col-reverse justify-end">
      <dt className="text-small text-charcoal-muted">{label}</dt>
      <dd className="font-display text-h3 text-forest tabular-nums">{value}</dd>
    </div>
  );
}

function Part({ title, note, more, children }: { title: string; note?: string; more?: { href: string; label: string }; children: React.ReactNode }) {
  return (
    <section className="mb-10">
      <h2 className="font-display text-h3 text-forest">{title}</h2>
      {note ? <p className="max-w-measure text-small text-charcoal-muted">{note}</p> : null}
      <div className="mt-3">{children}</div>
      {more ? (
        <Link href={more.href} className="mt-2 inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4">
          {more.label}
        </Link>
      ) : null}
    </section>
  );
}

function Choice({ href, title, body }: { href: string; title: string; body: string }) {
  return (
    <Link href={href} className="group flex items-center gap-4 rounded-panel border border-line bg-white p-5 hover:border-forest">
      <span className="min-w-0 flex-1">
        <span className="block font-display text-h4 text-forest group-hover:underline group-hover:underline-offset-4">{title}</span>
        <span className="mt-1 block text-charcoal-muted">{body}</span>
      </span>
      <ChevronRightIcon className="size-5 shrink-0 text-charcoal-muted" aria-hidden="true" />
    </Link>
  );
}
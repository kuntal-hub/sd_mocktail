import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { addDays, toLocalDate } from "@/core/dates";
import { customerPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { listPublicDishes } from "@/modules/food/queries";
import { Charge } from "@/modules/tastings/components/charge";
import { MyTastings } from "@/modules/tastings/components/my-tastings";
import { TastingForm } from "@/modules/tastings/components/tasting-form";
import { findKitchens, findTastingBookings, getTastingTerms, listMyTastings } from "@/modules/tastings/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("tasting");
  return { title: t("title"), description: t("description") };
}

/** Food tastings of one customer (§14.9): ask for one, and answer when we suggest another time. */
export default async function TastingsPage({ searchParams }: PageProps<"/[locale]/account/tastings">) {
  const customer = await customerPage();
  const asked = (await searchParams).booking;
  const [t, items, kitchens, bookings, food, terms] = await Promise.all([
    getTranslations("tasting"),
    listMyTastings(customer),
    findKitchens(customer),
    findTastingBookings(customer),
    listPublicDishes(customer),
    getTastingTerms(customer),
  ]);
  const from = addDays(toLocalDate(), 1);
  // The booking they came from; with only one there is nothing to choose.
  const bookingId = bookings.find((b) => b.id === asked)?.id ?? (bookings.length === 1 ? bookings[0]!.id : "");
  return (
    <>
      <Link href="/account/bookings" prefetch={false} className="inline-flex min-h-11 items-center text-forest underline underline-offset-4">
        {t("back")}
      </Link>
      <PageHeader title={t("title")} description={t("lead")} />
      {items.length > 0 ? (
        <PanelSection title={t("mine")}>
          <MyTastings items={items} from={from} />
        </PanelSection>
      ) : null}
      <PanelSection title={t("form.title")}>
        <p className="mb-6 max-w-measure font-medium">
          <Charge {...terms} />
        </p>
        <TastingForm kitchens={kitchens} bookings={bookings} dishes={food.dishes.map(({ id, name }) => ({ id, name }))} bookingId={bookingId} from={from} />
      </PanelSection>
    </>
  );
}

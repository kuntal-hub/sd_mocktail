import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { customerPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { BookingList } from "@/modules/bookings/components/booking-list";
import { listMyBookings } from "@/modules/bookings/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("booking");
  return { title: t("title") };
}

export default async function MyBookingsPage() {
  const customer = await customerPage();
  const [bookings, t, tasting, locale] = await Promise.all([listMyBookings(customer), getTranslations("booking"), getTranslations("tasting"), getLocale()]);
  const ask = (
    <Button asChild variant={bookings.length > 0 ? "secondary" : "primary"}>
      <Link href="/quote">{t("ask")}</Link>
    </Button>
  );
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("lead")}
        actions={
          <>
            {bookings.length > 0 ? ask : null}
            <Button asChild variant="secondary">
              <Link href="/account/tastings">{tasting("title")}</Link>
            </Button>
          </>
        }
      />
      {bookings.length > 0 ? (
        <BookingList items={bookings} locale={locale === "bn" ? "bn" : "en"} />
      ) : (
        <EmptyState title={t("empty")} description={t("emptyBody")} action={ask} />
      )}
    </>
  );
}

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
  const t = await getTranslations("panel.account");
  return { title: t("home") };
}

/** The customer's start screen. Planning, bookings and payments arrive in Phases 5 to 8 (CUS-04). */
export default async function AccountHomePage() {
  const customer = await customerPage();
  const [t, b, bookings, current] = await Promise.all([getTranslations("panel"), getTranslations("booking"), listMyBookings(customer), getLocale()]);
  if (bookings.length > 0) {
    return (
      <>
        <PageHeader title={t("greeting", { name: customer.name })} description={t("account.lead")} />
        <h2 className="mb-3 font-display text-h4 text-forest">{b("homeTitle")}</h2>
        <BookingList items={bookings.slice(0, 5)} locale={current === "bn" ? "bn" : "en"} />
        {bookings.length > 5 ? (
          <Button asChild variant="secondary" className="mt-6">
            <Link href="/account/bookings">{b("all")}</Link>
          </Button>
        ) : null}
      </>
    );
  }
  return (
    <>
      <PageHeader title={t("greeting", { name: customer.name })} description={t("account.lead")} />
      <EmptyState
        title={t("account.emptyTitle")}
        description={t("account.emptyBody")}
        action={
          <Button asChild variant="secondary">
            <Link href="/account/profile">{t("account.checkProfile")}</Link>
          </Button>
        }
      />
    </>
  );
}

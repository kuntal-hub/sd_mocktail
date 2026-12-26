import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { toLocalDate } from "@/core/dates";
import { towardsAdvance } from "@/core/finance";
import { formatINR } from "@/core/money";
import { upiPayLink } from "@/core/upi";
import { customerPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { qrPicture } from "@/lib/qr";
import { getMyBooking } from "@/modules/bookings/queries";
import { getUpi } from "@/modules/business/queries";
import { MyMoneySummary, MyPaymentList } from "@/modules/payments/components/my-payments";
import { PaidForm } from "@/modules/payments/components/paid-form";
import { type UpiDetails, UpiPanel } from "@/modules/payments/components/upi-panel";
import { getMyMoney } from "@/modules/payments/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("payment");
  return { title: t("title") };
}

/** Payments of one booking (PAY-03, CUS-09): where it stands, how to pay, and everything paid so far. */
export default async function MyPaymentsPage({ params }: PageProps<"/[locale]/account/bookings/[id]/payments">) {
  const customer = await customerPage();
  const { id } = await params;
  const booking = await getMyBooking(customer, id);
  const money = booking && (await getMyMoney(customer, id));
  if (!booking || !money) notFound();
  const [t, account] = await Promise.all([getTranslations("payment"), getUpi(customer)]);
  const cancelled = booking.cancellation?.status === "approved";
  // First the advance that holds the date, afterwards everything that is left.
  const advanceLeft = booking.step === "advance_due" ? Math.max(0, (booking.advanceRequiredPaise ?? 0) - towardsAdvance(money.receivedPaise, money.feesPaise)) : 0;
  const toPay = Math.min(advanceLeft || money.duePaise, Math.max(0, money.duePaise));
  const payable = !cancelled && toPay > 0;
  const request = account && payable ? { ...account, amountPaise: toPay, note: booking.number } : null;
  const link = request && upiPayLink(request);
  const upi: UpiDetails | null = request && link ? { id: request.id, name: request.name, amount: formatINR(toPay), note: request.note, link, qr: qrPicture(link) } : null;
  return (
    <>
      <Link href={`/account/bookings/${id}`} prefetch={false} className="inline-flex min-h-11 items-center text-forest underline underline-offset-4">
        {t("back")}
      </Link>
      <PageHeader title={t("title")} description={booking.number} />
      <div className="mb-8 flex flex-col gap-3">
        <MyMoneySummary money={money} cancelled={cancelled} />
        {cancelled && money.duePaise < 0 ? <p className="font-medium">{t("refundPending")}</p> : null}
        {booking.step === "refunded" ? <p className="font-medium text-success">{t("refundDone")}</p> : null}
      </div>
      {payable ? (
        <PanelSection title={t("upi.title")} description={upi ? t("upi.lead") : undefined}>
          <div className="flex flex-col gap-3">
            {advanceLeft > 0 ? <p className="font-medium">{t("advanceDue")}</p> : null}
            {upi ? <UpiPanel upi={upi} /> : <p>{t("upi.notReady")}</p>}
          </div>
        </PanelSection>
      ) : null}
      {upi ? (
        <PanelSection title={t("paid.title")} description={t("paid.lead")}>
          <PaidForm bookingId={id} amountPaise={toPay} today={toLocalDate()} />
        </PanelSection>
      ) : null}
      <PanelSection title={t("list.title")}>
        <MyPaymentList payments={money.payments} />
      </PanelSection>
    </>
  );
}

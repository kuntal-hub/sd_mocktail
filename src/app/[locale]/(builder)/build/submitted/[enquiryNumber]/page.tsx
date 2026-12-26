import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AlponaDivider } from "@/components/brand/alpona";
import { Button } from "@/components/ui/button";
import { customerPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { getSiteProfile, whatsappLink } from "@/modules/business/site";
import { findMyRequest } from "@/modules/events/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("event.submitted");
  return { title: t("title"), robots: { index: false, follow: false } };
}

/** After sending: the number, and what happens next (BME-06). Only for the customer who sent it. */
export default async function SubmittedPage({ params }: PageProps<"/[locale]/build/submitted/[enquiryNumber]">) {
  const customer = await customerPage();
  const [request, { whatsapp }, t] = await Promise.all([
    findMyRequest(customer, decodeURIComponent((await params).enquiryNumber)),
    getSiteProfile(customer),
    getTranslations("event.submitted"),
  ]);
  if (!request) notFound();
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 py-6">
      <AlponaDivider className="max-w-64 text-gold-ink" />
      <div>
        <h1 className="font-display text-h1 text-forest">{t("title")}</h1>
        <p className="mt-3 text-h4 font-semibold tabular-nums">{t("number", { number: request.number })}</p>
        <p className="mt-2 max-w-measure">{t("body")}</p>
      </div>
      <section className="rounded-panel border border-line bg-white p-5">
        <h2 className="font-display text-h3 text-forest">{t("nextTitle")}</h2>
        <ol className="mt-3 flex list-decimal flex-col gap-2 pl-5">
          {(["read", "quote", "answer"] as const).map((step) => (
            <li key={step}>{t(`next.${step}`)}</li>
          ))}
        </ol>
      </section>
      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link href={`/account/bookings/${request.bookingId}`} prefetch={false}>
            {t("open")}
          </Link>
        </Button>
        {whatsapp ? (
          <Button asChild variant="secondary">
            <a href={whatsappLink(whatsapp, t("whatsappText", { number: request.number }))} target="_blank" rel="noreferrer">
              {t("whatsapp")}
            </a>
          </Button>
        ) : null}
        <Button asChild variant="quiet">
          <Link href="/build/event" prefetch={false}>
            {t("again")}
          </Link>
        </Button>
      </div>
    </div>
  );
}

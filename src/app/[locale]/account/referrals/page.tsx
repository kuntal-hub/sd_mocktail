import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate } from "@/core/dates";
import { formatINR } from "@/core/money";
import { customerPage } from "@/lib/auth/page-guards";
import { getEnv } from "@/lib/env";
import { brandName, getBrand } from "@/modules/business/queries";
import { EnterCode, MyCode } from "@/modules/referrals/components/invite";
import { getMyReferrals, getReferralRules } from "@/modules/referrals/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("referral");
  return { title: t("title") };
}

/** Inviting friends (ADM-05). The page exists only while the owner has switched rewards on. */
export default async function ReferralsPage() {
  const customer = await customerPage();
  const rules = await getReferralRules(customer);
  if (!rules) notFound();
  const locale = (await getLocale()) === "bn" ? "bn" : "en";
  const [t, mine, brand] = await Promise.all([getTranslations("referral"), getMyReferrals(customer), getBrand(customer)]);
  const amount = formatINR(rules.rewardPaise);
  const message = mine.code ? t("message", { business: brandName(brand, locale), code: mine.code, url: `${getEnv().appUrl}/${locale}` }) : "";
  return (
    <>
      <PageHeader title={t("title")} description={t(`lead.${rules.kind}`, { amount })} />
      <PanelSection title={t("share")}>
        <MyCode code={mine.code} message={message} />
      </PanelSection>
      {mine.friends.length > 0 ? (
        <PanelSection title={t("friends")}>
          <ul className="divide-y divide-line rounded-panel border border-line bg-white">
            {mine.friends.map((f) => (
              <li key={f.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
                <div>
                  <p className="font-medium text-forest">{t(`state.${f.state}`)}</p>
                  <p className="text-small text-charcoal-muted">{t("since", { date: formatDate(f.since, locale) })}</p>
                </div>
                {f.state === "rejected" ? null : <p className="font-medium">{formatINR(f.rewardPaise)}</p>}
              </li>
            ))}
          </ul>
        </PanelSection>
      ) : null}
      {mine.mayEnterCode ? (
        <PanelSection title={t("invited")} description={t("invitedLead")}>
          <EnterCode />
        </PanelSection>
      ) : null}
    </>
  );
}

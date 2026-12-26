import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { formatDate } from "@/core/dates";
import type { Locale } from "@/lib/i18n/routing";
import { siteContext } from "@/modules/business/site";
import type { PolicyKey } from "@/modules/content/blocks";
import { getPublicBlock } from "@/modules/content/queries";
import { PageTop, Section } from "./section";
import { pageMetadata } from "./seo";

const PATHS: Record<PolicyKey, string> = { terms: "/terms", privacy: "/privacy", cancellation: "/cancellation-refund" };

export async function policyMetadata(policy: PolicyKey, locale: Locale): Promise<Metadata> {
  const t = await getTranslations("site.policy");
  return pageMetadata({ locale, path: PATHS[policy], title: t(`${policy}.title`), description: t(`${policy}.description`) });
}

/** Terms, privacy, cancellation (PUB-13). Says it is a draft until the owner has confirmed the text. */
export async function PolicyPage({ policy, locale }: { policy: PolicyKey; locale: Locale }) {
  const [t, block] = await Promise.all([getTranslations("site.policy"), getPublicBlock(await siteContext(), policy)]);
  return (
    <>
      <PageTop title={t(`${policy}.title`)} />
      <Section className="py-10 lg:py-16">
        <div className="flex max-w-measure flex-col gap-10">
          {block.reviewed ? null : <p className="rounded-crisp bg-warning-bg px-4 py-3 text-warning">{t("draft")}</p>}
          {block.items.map((i) => (
            <section key={i.title.en}>
              <h2 className="font-display text-h3 text-forest">{i.title[locale]}</h2>
              <p className="mt-2 whitespace-pre-line">{i.text[locale]}</p>
            </section>
          ))}
          {block.updatedAt ? <p className="text-small text-charcoal-muted">{t("updated", { date: formatDate(block.updatedAt, locale, "long") })}</p> : null}
        </div>
      </Section>
    </>
  );
}

import type { Metadata } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { AreaMessages } from "@/components/area-messages";
import { BrandMark } from "@/components/brand/logo/brand-mark";
import { Button } from "@/components/ui/button";
import { LanguageSwitch } from "@/components/ui/language-switch";
import { getActor } from "@/lib/auth/guards";
import { requestInfo } from "@/lib/auth/request";
import { Link } from "@/lib/i18n/navigation";
import { enforceRateLimit } from "@/lib/rate-limit";
import { brandName, getBrand, getBusinessContext } from "@/modules/business/queries";
import { AcceptInvite } from "@/modules/family/components/accept-invite";
import { getInvite } from "@/modules/family/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("family");
  return { title: t("title"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

/** An invitation to plan an event together. Joining needs an account with the address it was sent to. */
export default async function InvitePage({ params }: PageProps<"/[locale]/invite/[token]">) {
  await connection(); // whether it still works depends on the moment of the visit
  const { token } = await params;
  const ctx = await getBusinessContext();
  const { ip } = requestInfo(await headers());
  const allowed = await enforceRateLimit("shareView", "ip", ip ?? "unknown").then(
    () => true,
    () => false,
  );
  const [t, current, brand, invite, actor] = await Promise.all([
    getTranslations("family"),
    getLocale(),
    getBrand(ctx),
    allowed ? getInvite(ctx, token) : null,
    getActor(),
  ]);
  const locale = current === "bn" ? "bn" : "en";
  const event = invite && (invite.eventName || (invite.eventType && (invite.eventType[locale] || invite.eventType.en)) || t("unnamed"));
  return (
    <div className="flex min-h-dvh flex-col bg-ivory-deep">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <BrandMark logo={brand.logo} surface="light" size={36} className="shrink-0" />
          <span className="min-w-0 font-display text-caption leading-tight text-forest sm:text-body">{brandName(brand, locale)}</span>
        </div>
        <LanguageSwitch className="shrink-0 whitespace-nowrap" />
      </header>
      <main id="main" className="mx-auto w-full max-w-lg flex-1 px-4 py-10">
        {invite && event ? (
          <article className="flex flex-col items-start gap-5 rounded-panel border border-line bg-ivory p-6 sm:p-10">
            <h1 className="font-display text-h2 wrap-anywhere text-forest">{t("inviteCard.title", { name: invite.host })}</h1>
            <p className="wrap-anywhere">{t("inviteCard.body", { event, permission: t(`permissions.${invite.permission}`) })}</p>
            <p className="text-charcoal-muted">{t("inviteCard.address", { address: invite.sentTo })}</p>
            {actor?.role === "customer" ? (
              <AreaMessages only={["family.inviteCard", "family.errors"]}>
                <AcceptInvite invite={{ token }} />
              </AreaMessages>
            ) : actor ? (
              <p className="font-medium">{t("inviteCard.notCustomer")}</p>
            ) : (
              <>
                <div className="flex flex-wrap gap-3">
                  <Button asChild>
                    <Link href={`/login?next=${encodeURIComponent(`/${locale}/invite/${token}`)}`}>{t("inviteCard.signIn")}</Link>
                  </Button>
                  <Button asChild variant="secondary">
                    <Link href="/register">{t("inviteCard.register")}</Link>
                  </Button>
                </div>
                <p className="text-small text-charcoal-muted">{t("inviteCard.afterRegister")}</p>
              </>
            )}
          </article>
        ) : (
          <div className="flex flex-col gap-2 py-16">
            <h1 className="font-display text-h2 text-forest">{t("inviteCard.goneTitle")}</h1>
            <p>{t("inviteCard.goneBody")}</p>
          </div>
        )}
      </main>
    </div>
  );
}

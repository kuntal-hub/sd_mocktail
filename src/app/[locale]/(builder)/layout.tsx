import { UserRoundIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AreaMessages } from "@/components/area-messages";
import { MeniscusEdge } from "@/components/brand/alpona";
import { AppProviders } from "@/components/providers";
import { LanguageSwitch } from "@/components/ui/language-switch";
import { getViewer } from "@/lib/auth/viewer";
import { Link } from "@/lib/i18n/navigation";
import { SiteBrand, SiteBrandFallback } from "@/modules/business/components/site-brand";
import { StoreProvider } from "@/store/provider";

/** Not fetched ahead: every save would fetch the linked pages again, and the next click would wait for it (D-127). */
export const prefetch = "force-disabled";

/** The builders: little around the work itself, and one store for all of them (D-040). */
export default async function BuilderLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("common");
  const brand = { surface: "dark", size: 36, fallbackName: t("brand.name"), nameClassName: "font-display text-body max-md:sr-only" } as const;
  return (
    <div className="flex min-h-dvh flex-col bg-ivory">
      <a href="#main" className="sr-only z-50 rounded-crisp bg-white px-4 py-3 text-forest focus:not-sr-only focus:absolute focus:top-2 focus:left-2">
        {t("actions.skipToContent")}
      </a>
      <header className="surface-forest">
        <div className="mx-auto flex w-full max-w-[90rem] items-center justify-between gap-3 px-4 pt-3 md:px-6">
          <Link href="/" prefetch={false} className="flex min-h-11 min-w-0 items-center gap-3">
            <Suspense fallback={<SiteBrandFallback {...brand} />}>
              <SiteBrand {...brand} />
            </Suspense>
          </Link>
          <div className="flex shrink-0 items-center gap-1">
            <Suspense fallback={null}>
              <AccountLink />
            </Suspense>
            <LanguageSwitch />
          </div>
        </div>
        <MeniscusEdge from="forest" to="ivory" className="h-6 sm:h-8" />
      </header>
      <main id="main" className="mx-auto w-full max-w-[90rem] flex-1 px-4 pt-2 pb-12 md:px-6">
        <AreaMessages only={["builder", "event", "packages", "pricing", "catalog"]}>
          <AppProviders>
            <StoreProvider>{children}</StoreProvider>
          </AppProviders>
        </AreaMessages>
      </main>
    </div>
  );
}

async function AccountLink() {
  const { viewer } = await getViewer();
  const t = await getTranslations("builder");
  if (viewer === "other") return null;
  return (
    <Link
      href={viewer === "customer" ? "/account" : "/login"}
      prefetch={false}
      className="inline-flex min-h-11 items-center gap-2 rounded-pill px-3 font-medium text-ivory hover:bg-ivory/8"
    >
      <UserRoundIcon className="size-5" aria-hidden="true" />
      <span className="max-sm:sr-only">{t(viewer === "customer" ? "account" : "signIn")}</span>
    </Link>
  );
}

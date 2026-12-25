"use client";

import { FileTextIcon, HomeIcon, type LucideIcon, UserRoundIcon, UtensilsIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type * as React from "react";
import { MeniscusEdge } from "@/components/brand/alpona";
import { type BrandLogo, BrandMark } from "@/components/brand/logo/brand-mark";
import { LanguageSwitch } from "@/components/ui/language-switch";
import { Link, usePathname } from "@/lib/i18n/navigation";
import { SignOutButton } from "@/components/forms/sign-out-button";
import { cn } from "@/lib/utils";
import { signOutAction } from "@/modules/users/actions";

/** Only pages that exist are listed (HON-05); each phase adds its own. */
interface PanelItem {
  href: string;
  key: string;
  icon: LucideIcon;
}
const ITEMS: Record<"account" | "vendor", PanelItem[]> = {
  account: [
    { href: "/account", key: "home", icon: HomeIcon },
    { href: "/account/menus", key: "menus", icon: UtensilsIcon },
    { href: "/account/profile", key: "profile", icon: UserRoundIcon },
  ],
  vendor: [
    { href: "/vendor", key: "home", icon: HomeIcon },
    { href: "/vendor/documents", key: "documents", icon: FileTextIcon },
    { href: "/vendor/profile", key: "profile", icon: UserRoundIcon },
  ],
};

/**
 * Customer and vendor panels (DESIGN-SYSTEM §7.4): a forest header band with the sections on wide
 * screens, and a bottom bar of at most five on phones. `locked` hides the sections for a vendor who
 * is not approved: they see only the status screen.
 */
export function PanelShell({
  area,
  brand,
  locked = false,
  actions,
  children,
}: {
  area: "account" | "vendor";
  /** the business name in the reader's language, and the logo in use */
  brand: { name: string; logo: BrandLogo };
  locked?: boolean;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const t = useTranslations("panel");
  const common = useTranslations("common");
  const locale = useLocale();
  const pathname = usePathname();
  const signOut = () => signOutAction(locale);
  const items = locked ? [] : ITEMS[area];
  const isCurrent = (href: string) =>
    href === `/${area}` ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="flex min-h-dvh flex-col bg-ivory">
      <a
        href="#main"
        className="sr-only z-50 rounded-crisp bg-white px-4 py-3 text-forest focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        {common("actions.skipToContent")}
      </a>
      <header className="surface-forest">
        <div className="mx-auto flex w-full max-w-panel items-center justify-between gap-2 px-4 pt-3 md:px-6">
          <Link href={`/${area}`} className="flex min-h-11 min-w-0 items-center gap-3">
            <BrandMark logo={brand.logo} surface="dark" size={36} className="shrink-0" />
            {/* No room beside the bell and the language switch on phones; the mark already says SD. */}
            <span className="truncate font-display text-body max-sm:sr-only">{brand.name}</span>
          </Link>
          <div className="flex shrink-0 items-center gap-1">
            {actions}
            <LanguageSwitch />
            <SignOutButton action={signOut} variant="quiet" size="sm" className="hidden lg:inline-flex">
              {t("signOut")}
            </SignOutButton>
          </div>
        </div>
        {items.length > 0 ? (
          <nav aria-label={t("sections")} className="mx-auto hidden w-full max-w-panel px-6 lg:block">
            <ul className="flex gap-1">
              {items.map(({ href, key }) => (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={isCurrent(href) ? "page" : undefined}
                    className={cn(
                      "inline-flex min-h-11 items-center border-b-2 px-3 font-medium",
                      isCurrent(href) ? "border-gold" : "border-transparent hover:border-ivory/40",
                    )}
                  >
                    {t(`${area}.${key}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        <MeniscusEdge from="forest" to="ivory" className="h-6 sm:h-8" />
      </header>

      <main id="main" className="mx-auto w-full max-w-panel flex-1 px-4 pt-4 pb-12 md:px-6">
        {children}
        <SignOutButton action={signOut} variant="secondary" className="mt-12 lg:hidden">
          {t("signOut")}
        </SignOutButton>
      </main>

      {items.length > 0 ? (
        <nav
          aria-label={t("sections")}
          className="sticky bottom-0 z-20 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          <ul className="mx-auto flex max-w-lg justify-around">
            {items.map(({ href, key, icon: Icon }) => (
              <li key={href} className="flex-1">
                <Link
                  href={href}
                  aria-current={isCurrent(href) ? "page" : undefined}
                  className={cn(
                    "flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-caption",
                    isCurrent(href) ? "font-medium text-forest" : "text-charcoal-muted",
                  )}
                >
                  <Icon className="size-6" aria-hidden="true" strokeWidth={isCurrent(href) ? 2.25 : 1.75} />
                  {t(`${area}.${key}`)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}

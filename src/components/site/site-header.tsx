import { ChevronDownIcon, MenuIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { BrandMark } from "@/components/brand/logo/brand-mark";
import { Button } from "@/components/ui/button";
import { LanguageSwitch } from "@/components/ui/language-switch";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import type { SiteProfile } from "@/modules/business/site";
import type { SiteNavKey } from "@/modules/content/site-nav";
import { SITE_PATHS } from "@/modules/content/site-paths";
import { NavLink } from "./nav-link";
import { PopoverPanel } from "./popover-panel";

const ACCOUNT_LINKS = [
  { href: "/login", key: "customerSignIn" },
  { href: "/register", key: "customerRegister" },
  { href: "/vendor-login", key: "vendorSignIn" },
  { href: "/vendor-register", key: "vendorRegister" },
] as const;

/** Header of the public website (PUB-18): only pages that exist and have something to show. */
export async function SiteHeader({ profile, nav, locale }: { profile: SiteProfile; nav: SiteNavKey[]; locale: Locale }) {
  const t = await getTranslations("site.nav");
  // The desktop bar has room for six; the rest is in the footer and in the phone menu.
  const bar = nav.slice(0, 6);
  const menuLink = "flex min-h-11 items-center rounded-crisp px-3 hover:bg-forest/6 aria-[current=page]:font-semibold";
  return (
    <header className="surface-forest sticky top-0 z-40">
      <div className="mx-auto flex h-16 max-w-content items-center gap-2 px-4 sm:gap-4 sm:px-6 lg:h-18 lg:px-10">
        <Link href="/" className="mr-auto flex min-h-11 min-w-0 items-center gap-2 rounded-crisp sm:gap-3">
          <BrandMark logo={profile.logo} surface="dark" size={40} className="shrink-0" />
          <span className="line-clamp-3 max-w-52 font-display text-caption leading-tight sm:line-clamp-2 sm:text-body sm:leading-tight">{profile.name[locale]}</span>
        </Link>
        <nav aria-label={t("label")} className="hidden xl:block">
          <ul className="flex items-center">
            {bar.map((key) => (
              <li key={key}>
                <NavLink
                  href={SITE_PATHS[key]}
                  className="flex min-h-11 items-center rounded-crisp px-3 underline-offset-8 hover:underline aria-[current=page]:underline aria-[current=page]:decoration-gold aria-[current=page]:decoration-2"
                >
                  {t(key)}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <LanguageSwitch className="hidden px-2 md:inline-flex" />
        <Button variant="quiet" size="sm" className="hidden px-2 md:inline-flex" popoverTarget="sign-in-menu">
          {t("signIn")}
          <ChevronDownIcon />
        </Button>
        <Button asChild size="sm" className="shrink-0 max-[359px]:hidden sm:min-h-11 sm:text-body">
          <Link href="/quote">{t("quote")}</Link>
        </Button>
        <Button variant="quiet" size="icon" className="-mr-2 xl:hidden" popoverTarget="site-menu" aria-label={t("menu")}>
          <MenuIcon className="size-6" />
        </Button>
      </div>
      <PopoverPanel id="sign-in-menu" className="surface-ivory top-18 right-4 w-72 rounded-panel shadow-float lg:right-10">
        <ul className="p-2">
          {ACCOUNT_LINKS.map((l) => (
            <li key={l.key}>
              <Link href={l.href} className={menuLink}>
                {t(l.key)}
              </Link>
            </li>
          ))}
        </ul>
      </PopoverPanel>
      <PopoverPanel id="site-menu" className="surface-ivory top-16 right-0 h-[calc(100dvh-4rem)] w-full max-w-sm translate-x-full overflow-y-auto overscroll-contain shadow-float transition-[translate,display,overlay] transition-discrete duration-300 ease-out open:translate-x-0 lg:top-18 lg:h-[calc(100dvh-4.5rem)] starting:open:translate-x-full">
        <nav aria-label={t("menu")} className="flex flex-col gap-4 p-4 pb-24">
          <ul className="font-display text-h4 text-forest">
            {nav.map((key) => (
              <li key={key}>
                <NavLink href={SITE_PATHS[key]} className={`${menuLink} min-h-12`}>
                  {t(key)}
                </NavLink>
              </li>
            ))}
          </ul>
          <Button asChild className="min-[360px]:hidden">
            <Link href="/quote">{t("quote")}</Link>
          </Button>
          <ul className="border-t border-line pt-4">
            {ACCOUNT_LINKS.map((l) => (
              <li key={l.key}>
                <Link href={l.href} className={menuLink}>
                  {t(l.key)}
                </Link>
              </li>
            ))}
            <li className="md:hidden">
              <LanguageSwitch />
            </li>
          </ul>
        </nav>
      </PopoverPanel>
    </header>
  );
}

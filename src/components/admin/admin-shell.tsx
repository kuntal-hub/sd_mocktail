"use client";

import { MenuIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as React from "react";
import { type BrandLogo, BrandMark } from "@/components/brand/logo/brand-mark";
import { SignOutButton } from "@/components/forms/sign-out-button";
import { Dialog, DialogTitle, DialogTrigger, SheetContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { ownerSignOutAction } from "@/modules/users/actions";
import { ADMIN_GROUPS } from "./admin-nav";

/**
 * Owner panel frame (DESIGN-SYSTEM §7.4): forest sidebar from 1024 px, a menu sheet with the same
 * eight groups below that. English only (D-046).
 */
export function AdminShell({
  ownerName,
  logo,
  actions,
  children,
}: {
  ownerName: string;
  logo: BrandLogo;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <div className="min-h-dvh bg-ivory lg:grid lg:grid-cols-[16.5rem_1fr]">
      <a
        href="#main"
        className="sr-only z-50 rounded-crisp bg-white px-4 py-3 text-forest focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Skip to main content
      </a>
      <aside className="surface-forest sticky top-0 hidden h-dvh flex-col overflow-y-auto lg:flex">
        <Brand logo={logo} />
        <Groups />
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="surface-forest sticky top-0 z-20 flex min-h-14 items-center justify-between gap-2 px-4 lg:border-b lg:border-line lg:bg-white lg:px-6 lg:text-charcoal">
          <div className="lg:hidden">
            <Brand logo={logo} compact />
          </div>
          <p className="hidden text-charcoal-muted lg:block">{ownerName}</p>
          <div className="flex items-center gap-1">
            {actions}
            <SignOutButton
              action={ownerSignOutAction}
              variant="quiet"
              size="sm"
              className="hidden lg:inline-flex lg:text-forest lg:hover:bg-forest/6"
            >
              Sign out
            </SignOutButton>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger className="inline-flex min-h-11 items-center gap-2 rounded-pill px-3 font-medium lg:hidden">
                <MenuIcon className="size-5" aria-hidden="true" />
                Menu
              </DialogTrigger>
              <SheetContent side="right" className="surface-forest overflow-y-auto bg-forest text-ivory">
                <DialogTitle className="text-h4 text-ivory">Owner panel</DialogTitle>
                <Groups onNavigate={() => setOpen(false)} />
                <SignOutButton action={ownerSignOutAction} variant="secondary" className="mx-3 mt-2 self-start">
                  Sign out
                </SignOutButton>
              </SheetContent>
            </Dialog>
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-panel flex-1 px-4 py-6 md:px-6 md:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}

function Brand({ logo, compact = false }: { logo: BrandLogo; compact?: boolean }) {
  return (
    <Link href="/admin" prefetch={false} className={cn("flex min-h-11 items-center gap-3", !compact && "px-6 pt-5 pb-3")}>
      <BrandMark logo={logo} surface="dark" size={compact ? 32 : 40} className="shrink-0" />
      <span className="font-display text-body">Owner panel</span>
    </Link>
  );
}

const HREFS = ADMIN_GROUPS.flatMap((g) => g.items.flatMap((i) => i.href ?? []));

/** The menu item a page belongs to: the longest address it starts with, so only one is marked. */
export function currentHref(pathname: string): string | undefined {
  const matches = HREFS.filter((h) => pathname === h || (h !== "/admin" && pathname.startsWith(`${h}/`)));
  return matches.sort((a, b) => b.length - a.length)[0];
}

function Groups({ onNavigate }: { onNavigate?: () => void }) {
  const here = currentHref(usePathname());
  return (
    <nav aria-label="Owner panel" className="flex flex-col gap-4 px-3 py-3">
      {ADMIN_GROUPS.map((group) => (
        <div key={group.label}>
          <h2 className="px-3 pb-1 text-caption font-medium text-ivory/75">{group.label}</h2>
          <ul>
            {group.items.map(({ label, href }) => {
              if (!href) {
                return (
                  <li key={label} className="flex min-h-9 items-center justify-between gap-2 px-3 text-ivory/70">
                    {label}
                    <span className="text-caption">Soon</span>
                  </li>
                );
              }
              const current = href === here;
              return (
                <li key={label}>
                  <Link
                    href={href}
                    prefetch={false}
                    onClick={onNavigate}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center rounded-crisp px-3",
                      current ? "bg-emerald font-medium shadow-[inset_3px_0_0_var(--color-gold)]" : "hover:bg-emerald",
                    )}
                  >
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

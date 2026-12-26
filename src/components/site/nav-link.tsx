"use client";

import type * as React from "react";
import { Link, usePathname } from "@/lib/i18n/navigation";

/** A menu link that marks the page the visitor is on. */
export function NavLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const here = pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link href={href} aria-current={here ? "page" : undefined} className={className}>
      {children}
    </Link>
  );
}

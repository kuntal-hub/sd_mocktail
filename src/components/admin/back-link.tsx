import { ChevronLeftIcon } from "lucide-react";
import Link from "next/link";
import type * as React from "react";

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} prefetch={false} className="-ml-1 mb-2 inline-flex min-h-11 items-center gap-1 text-forest hover:underline">
      <ChevronLeftIcon className="size-4" aria-hidden="true" />
      {children}
    </Link>
  );
}

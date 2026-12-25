import Link from "next/link";
import { cn } from "@/lib/utils";

/** Tabs that are links (`?view=`), so each view has its own address and loads only its own data. */
export function ViewTabs({
  label,
  current,
  tabs,
}: {
  label: string;
  current: string;
  tabs: { key: string; label: string; href: string }[];
}) {
  return (
    <nav aria-label={label} className="mb-6 flex max-w-full gap-1 overflow-x-auto border-b border-line [scrollbar-width:none]">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          prefetch={false}
          aria-current={tab.key === current ? "page" : undefined}
          className={cn(
            "-mb-px inline-flex min-h-11 shrink-0 items-center border-b-2 px-4 font-medium whitespace-nowrap",
            tab.key === current ? "border-forest text-forest" : "border-transparent text-charcoal-muted hover:text-forest",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

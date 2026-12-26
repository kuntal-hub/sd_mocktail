"use client";

import { ChevronLeftIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/toggle-group";
import { Link } from "@/lib/i18n/navigation";
import { cn } from "@/lib/utils";
import { countPlaces } from "../../edit";
import { useBuilder } from "./builder-context";
import { DishBrowser } from "./dish-browser";
import { Notices, SaveStatus } from "./save-control";

/** The top of every builder: back, the name (typed in place) and whether it is saved. */
export function BuilderBar({ title, nameLabel, back, actions }: { title: string; nameLabel: string; back: string; actions?: React.ReactNode }) {
  const t = useTranslations("builder");
  const { draft, edit } = useBuilder();
  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-h-11 items-center justify-between gap-4">
        <Link
          href={back}
          prefetch={false}
          className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-pill pr-3 pl-1 font-medium text-forest hover:bg-forest/6"
        >
          <ChevronLeftIcon className="size-5" aria-hidden="true" />
          {t("back")}
        </Link>
        <SaveStatus />
      </div>
      <h1 className="sr-only">{title}</h1>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <label className="flex min-w-0 flex-1 flex-col gap-1 sm:max-w-xl">
          <span className="text-small text-charcoal-muted">{nameLabel}</span>
          <input
            value={draft.name}
            maxLength={80}
            placeholder={title}
            onChange={(e) => edit(() => ({ name: e.target.value }))}
            className="w-full min-w-0 rounded-crisp border-b border-line-strong bg-transparent py-1 font-display text-h3 text-forest placeholder:text-charcoal-muted hover:border-forest sm:text-h2"
          />
        </label>
        {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}

/**
 * Dishes, the plan and the price. Side by side on a wide screen; two tabs beside the price on a tablet;
 * two tabs over a fixed price bar on a phone (§7.3).
 */
export function BuilderColumns({ price, children, planLabel, showDishes = true }: { price: React.ReactNode; children: (toDishes: () => void) => React.ReactNode; planLabel?: string; showDishes?: boolean }) {
  const t = useTranslations("builder");
  const { draft } = useBuilder();
  const [tab, setTab] = React.useState<"dishes" | "plan">("plan");
  const count = countPlaces(draft.sections);
  const [top, setTop] = React.useState<HTMLDivElement | null>(null);
  const show = (next: "dishes" | "plan") => {
    setTab(next);
    // Starts the other list at its top, but never jumps when the tabs are still in view.
    if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView();
  };
  return (
    <div
      ref={setTop}
      className={cn(
        "grid scroll-mt-4 items-start gap-6 md:grid-cols-[minmax(0,1fr)_19rem] lg:gap-8",
        showDishes ? "xl:grid-cols-[24rem_minmax(0,1fr)_20rem]" : "lg:grid-cols-[minmax(0,1fr)_21rem]",
      )}
    >
      {showDishes ? (
        <div className="sticky top-0 z-20 -mx-4 bg-ivory px-4 py-2 md:-mx-1 md:px-1 xl:hidden">
          <SegmentedControl aria-label={t("menu.tabs")} value={tab} onValueChange={(v) => show(v as typeof tab)} className="flex w-full">
            <SegmentedControlItem value="dishes" className="min-h-11 flex-1">
              {t("menu.dishesTab")}
            </SegmentedControlItem>
            <SegmentedControlItem value="plan" className="min-h-11 flex-1">
              {planLabel ?? t("menu.menuTab", { count })}
            </SegmentedControlItem>
          </SegmentedControl>
        </div>
      ) : null}
      {showDishes ? (
        <section
          aria-labelledby="find-dishes"
          // On a wide screen the list stays beside the menu and scrolls by itself.
          className={cn(
            "rounded-panel border border-line bg-white p-4 sm:p-5 md:row-start-2 xl:sticky xl:top-6 xl:row-start-1 xl:max-h-[calc(100dvh-3rem)] xl:overflow-y-auto",
            tab === "dishes" ? "" : "max-xl:hidden",
          )}
        >
          <h2 id="find-dishes" className="mb-4 font-display text-h3 text-forest">
            {t("dishes.title")}
          </h2>
          <DishBrowser />
        </section>
      ) : null}
      <div className={cn("flex min-w-0 flex-col gap-4", showDishes && "md:row-start-2 xl:row-start-1", showDishes && tab !== "plan" && "max-xl:hidden")}>
        {children(() => show("dishes"))}
      </div>
      <div className={cn("max-md:contents", showDishes && "md:row-span-2 md:row-start-1 xl:row-span-1")}>{price}</div>
    </div>
  );
}

export function BuilderPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-5">
      {children}
      {/* Room for the fixed price bar on phones */}
      <div className="h-24 md:hidden" aria-hidden="true" />
    </div>
  );
}

export function BuilderLoading({ label }: { label: string }) {
  return (
    <div className="flex flex-col gap-5" role="status">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-11 w-40" />
      <Skeleton className="h-12 w-full max-w-xl" />
      <div className="grid gap-6 md:grid-cols-[1fr_19rem]">
        <Skeleton className="h-96 w-full" />
        <Skeleton className="h-72 w-full max-md:hidden" />
      </div>
    </div>
  );
}

export { Notices };

/** The facts of a plan above its columns, as many beside each other as fit. */
export function BuilderFacts({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid gap-4 rounded-panel border border-line bg-white p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]">{children}</div>
  );
}

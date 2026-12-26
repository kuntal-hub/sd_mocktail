"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { toast } from "sonner";
import { useErrorText } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { formatINR } from "@/core/money";
import type { Result } from "@/core/result";
import { Link } from "@/lib/i18n/navigation";
import type { Text2 } from "@/modules/catalog/dto";
import type { DraftSaveInput } from "@/modules/menus/draft";
import { GuestsField, TypeField } from "@/modules/menus/components/builder/basics";
import { BuilderProvider, type BuilderSetup, type DraftLocks, useBuilder } from "@/modules/menus/components/builder/builder-context";
import { BuilderBar, BuilderColumns, BuilderFacts, BuilderLoading, BuilderPage } from "@/modules/menus/components/builder/builder-frame";
import { MenuEditor, UndoLine } from "@/modules/menus/components/builder/menu-editor";
import { MenuPreview } from "@/modules/menus/components/builder/menu-preview";
import { EventFields, ExtrasEditor, NotesField, PlanCard, ServicesEditor, ThemePicker, useServiceName } from "@/modules/menus/components/builder/plan-parts";
import { PricePanel } from "@/modules/menus/components/builder/price-panel";
import { Actions, Notice, Notices } from "@/modules/menus/components/builder/save-control";
import { fitDraft, type PackageCopy, packageToPrice } from "@/modules/packages/base";
import type { OtherPackage } from "@/modules/packages/queries";
import { keepPackageDraftAction, refreshPackageDraftAction, savePackageDraftAction } from "../actions";
import type { PackageDraft } from "../queries";
import { cheaperPackages } from "../tiers";
import { DayNotice, PlaceFields, TimeFields } from "./event-fields";
import { type Contact, SendCard } from "./send-plan";

interface Props {
  setup: BuilderSetup;
  packageName: Text2;
  /** The package for a new version; the customer's own copy for a saved one */
  copy: PackageCopy;
  suggested: string[];
  news: PackageDraft["news"];
  back: string;
  contact: Contact | null;
  /** The rest of the website's packages, to compare with */
  others: OtherPackage[];
}

/** A customer's own version of a package (PKG-05), with the difference in price for every change (PKP-07). */
export function PackageCustomiser({ setup, copy, ...rest }: Props) {
  const t = useTranslations("builder");
  const save = React.useCallback((input: DraftSaveInput) => savePackageDraftAction(copy.id, input), [copy.id]);
  const pkg = React.useMemo(() => packageToPrice(copy), [copy]);
  const locks = React.useMemo(
    (): DraftLocks => ({
      menu: !copy.rules.menu,
      premium: !copy.rules.premium,
      cateringType: !copy.rules.cateringType,
      guests: !copy.rules.guests,
      services: !copy.rules.services,
      minGuests: copy.minGuests,
      maxGuests: copy.maxGuests,
    }),
    [copy],
  );
  return (
    <BuilderProvider setup={setup} save={save} pkg={pkg} locks={locks} loading={<BuilderLoading label={t("loading")} />}>
      <Screen copy={copy} {...rest} />
    </BuilderProvider>
  );
}

function Screen({ copy, packageName, suggested, news, back, contact, others }: Omit<Props, "setup">) {
  const t = useTranslations("packages");
  const locale = useLocale() as "en" | "bn";
  const { draft, edit, config, locks } = useBuilder();
  const serviceName = useServiceName();
  const name = packageName[locale];

  // Work that waited in this browser may be older than the package: bring back what cannot be changed.
  const fitted = React.useRef(false);
  React.useEffect(() => {
    if (fitted.current) return;
    fitted.current = true;
    edit((d) => {
      const next = fitDraft(d, copy, copy.base, (id) => config.dishes[id]?.premium ?? false);
      return JSON.stringify(next) === JSON.stringify(d) ? null : next;
    });
  }, [edit, copy, config]);

  return (
    <BuilderPage>
      <BuilderBar title={name} nameLabel={t("name")} back={back} actions={draft.sections.length > 0 ? <MenuPreview /> : null} />
      <p className="-mt-2 text-charcoal-muted">{t("from", { name })}</p>
      <Notices>
        <News news={news} />
      </Notices>
      <BuilderFacts>
        <GuestsField help={guestsHelp(t, copy)} />
        <TypeField />
        <EventFields />
        <TimeFields />
        <PlaceFields />
      </BuilderFacts>
      <DayNotice />
      <BuilderColumns price={<PricePanel />} showDishes={!locks.menu} planLabel={t("planTab", { count: draft.sections.reduce((n, s) => n + s.slots.length, 0) })}>
        {(toDishes) => (
          <>
            <div className="rounded-panel border border-line bg-white p-4 sm:p-5">
              <MenuEditor
                actions={locks.menu ? <p className="text-small text-charcoal-muted">{t("locked.menu")}</p> : null}
                empty={<NoDishes onAdd={locks.menu ? undefined : toDishes} />}
              />
            </div>
            <ServicesEditor required={copy.base.services.filter((s) => s.required).map((s) => s.serviceId)} suggested={suggested} />
            <ExtrasEditor />
            {copy.rules.decorationTheme ? <ThemePicker /> : null}
            <CheaperPackages others={others} />
            <NotesField />
            <SendCard contact={contact} />
          </>
        )}
      </BuilderColumns>
      <UndoLine className="bottom-24 md:bottom-4 md:max-w-md" serviceName={serviceName} />
    </BuilderPage>
  );
}

/** Another package may cost less for the same guests (§14.2). This version stays as it is. */
function CheaperPackages({ others }: { others: OtherPackage[] }) {
  const t = useTranslations("packages.cheaper");
  const locale = useLocale() as "en" | "bn";
  const { config, draft, result, setup } = useBuilder();
  const found = React.useMemo(
    () => cheaperPackages(config, { guests: draft.guests, eventDate: draft.eventDate, result }, others, setup.today),
    [config, draft.guests, draft.eventDate, result, others, setup.today],
  );
  if (found.length === 0) return null;
  return (
    <PlanCard id="cheaper-packages" title={t("title")} help={t("help", { count: draft.guests })}>
      <ul className="divide-y divide-line border-y border-line" data-testid="cheaper-packages">
        {found.map((p) => (
          <li key={p.slug} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
            <Link href={`/packages/${p.slug}`} prefetch={false} className="flex min-h-11 items-center font-medium text-forest underline underline-offset-4">
              {p.name[locale] || p.name.en}
            </Link>
            <span className="tabular-nums">{t("less", { amount: formatINR(p.savingPaise) })}</span>
          </li>
        ))}
      </ul>
    </PlanCard>
  );
}

function guestsHelp(t: ReturnType<typeof useTranslations<"packages">>, { rules, base, minGuests: min, maxGuests: max }: PackageCopy): string | undefined {
  if (!rules.guests) return t("locked.guests", { count: base.guests });
  if (min !== null && max !== null) return t("locked.range", { min, max });
  if (min !== null) return t("locked.min", { min });
  return max === null ? undefined : t("locked.max", { max });
}

function NoDishes({ onAdd }: { onAdd?: () => void }) {
  const t = useTranslations("builder.editor");
  return (
    <div className="flex flex-col items-start gap-3">
      <p>{t("emptyTitle")}</p>
      {onAdd ? (
        <Button onClick={onAdd} className="xl:hidden">
          {t("browse")}
        </Button>
      ) : null}
    </div>
  );
}

/** "This package was updated" (PKG-06). The buttons wait until the customer's own changes are saved. */
function News({ news }: { news: PackageDraft["news"] }) {
  const t = useTranslations("packages.updated");
  const errorText = useErrorText();
  const { state, saved } = useBuilder();
  const [busy, setBusy] = React.useState(false);
  if (news === "none" || !state.recordId) return null;
  if (news === "gone") return <Notice>{t("gone")}</Notice>;
  const run = async (action: (id: string) => Promise<Result<void>>, done: string) => {
    setBusy(true);
    const result = await action(state.recordId).catch(() => null);
    if (result?.ok) {
      toast.success(done);
      window.location.reload();
      return;
    }
    toast.error(errorText(result ? result.error : { messageKey: "errors.offline" }));
    setBusy(false);
  };
  return (
    <Notice title={t("title")}>
      {t("body")}
      <Actions>
        <Button size="sm" loading={busy} disabled={!saved} onClick={() => run(refreshPackageDraftAction, t("refreshed"))}>
          {t("refresh")}
        </Button>
        <Button size="sm" variant="secondary" disabled={!saved || busy} onClick={() => run(keepPackageDraftAction, t("kept"))}>
          {t("keep")}
        </Button>
      </Actions>
    </Notice>
  );
}

"use client";

import { CheckIcon, PlusIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { useErrorText } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import { type LocalDate, toLocalDate } from "@/core/dates";
import { COMPARE_NARROW, COMPARE_WIDE } from "@/core/vendor-work";
import { useRouter } from "@/lib/i18n/navigation";
import { wishVendorAction } from "@/modules/events/actions";
import { type Comparison, compareHref } from "../../compare";

const never = () => () => {};

/** The day is part of the address, so everything on the page is about that day. */
export function CompareDate({ state }: { state: Comparison }) {
  const t = useTranslations("compare");
  const router = useRouter();
  const today = React.useSyncExternalStore(never, () => toLocalDate(new Date()), () => undefined);
  const go = (date: LocalDate | null) => router.push(compareHref({ ...state, date }), { scroll: false });
  return (
    <div className="flex flex-wrap items-end gap-3">
      <Field label={t("date")} optional help={t("dateHelp")} className="w-full max-w-xs">
        <DatePicker value={state.date} min={today} onValueChange={(v) => go((v || null) as LocalDate | null)} />
      </Field>
      {state.date ? (
        <Button variant="quiet" onClick={() => go(null)}>
          {t("clearDate")}
        </Button>
      ) : null}
    </div>
  );
}

/** Puts a vendor into the comparison or takes them out. How many fit depends on the screen (§14.10). */
export function PickVendor({ state, id, name }: { state: Comparison; id: string; name: string }) {
  const t = useTranslations("compare");
  const router = useRouter();
  const [full, setFull] = React.useState<number | null>(null);
  const [busy, start] = React.useTransition();
  const chosen = state.vendorIds.includes(id);
  const toggle = () => {
    const room = window.matchMedia("(min-width: 48rem)").matches ? COMPARE_WIDE : COMPARE_NARROW;
    if (!chosen && state.vendorIds.length >= room) return setFull(room);
    setFull(null);
    const vendorIds = chosen ? state.vendorIds.filter((v) => v !== id) : [...state.vendorIds, id];
    start(() => router.push(compareHref({ ...state, vendorIds }), { scroll: false }));
  };
  return (
    <div className="flex flex-col items-start gap-2">
      <Button variant={chosen ? "primary" : "secondary"} size="sm" loading={busy} onClick={toggle} aria-label={t(chosen ? "removeName" : "addName", { name })}>
        {chosen ? <XIcon aria-hidden="true" /> : <PlusIcon aria-hidden="true" />}
        {t(chosen ? "remove" : "add")}
      </Button>
      <p role="status" className="text-small font-medium text-danger empty:hidden">
        {full && !chosen && state.vendorIds.length >= full ? t("full", { count: full }) : null}
      </p>
    </div>
  );
}

/** Wishes for a vendor on the customer's own event (CMP-04). */
export function WishVendor({ eventId, vendorId, on }: { eventId: string; vendorId: string; on: boolean }) {
  const t = useTranslations("compare");
  const text = useErrorText();
  const [error, setError] = React.useState<string | null>(null);
  const [busy, start] = React.useTransition();
  const change = () =>
    start(async () => {
      const result = await wishVendorAction({ eventId, vendorId, on: !on }).catch(() => null);
      setError(result?.ok ? null : text(result ? result.error : { messageKey: "errors.offline" }));
    });
  return (
    <div className="flex flex-col items-start gap-2">
      {on ? (
        <p className="inline-flex items-center gap-2 font-medium text-success">
          <CheckIcon className="size-5" aria-hidden="true" />
          {t("wished")}
        </p>
      ) : null}
      <Button variant={on ? "quiet" : "primary"} size="sm" loading={busy} onClick={change}>
        {t(on ? "unwish" : "wish")}
      </Button>
      {error ? (
        <p role="alert" className="text-small font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
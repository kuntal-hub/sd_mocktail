"use client";

import { XIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { Controller } from "react-hook-form";
import { ChoiceSelect } from "@/components/forms/choice-select";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { useRequestKey } from "@/components/forms/use-request-key";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/command";
import { DatePicker, TimePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import type { LocalDate } from "@/core/dates";
import { MAX_TASTING_DISHES, MAX_TASTING_PEOPLE } from "@/core/tastings";
import type { Text2 } from "@/modules/catalog/dto";
import { checkTastingDayAction, requestTastingAction } from "../actions";
import type { BookingChoice } from "../queries";
import { tastingForm } from "../schema";

interface Props {
  kitchens: { id: string; name: string }[];
  bookings: BookingChoice[];
  dishes: { id: string; name: Text2 }[];
  bookingId: string;
  /** the first day that can be chosen */
  from: LocalDate;
}

/** TST-01. The charge stands above the form, so nobody asks for something without knowing what it costs. */
export function TastingForm({ kitchens, bookings, dishes, bookingId, from }: Props) {
  const t = useTranslations("tasting.form");
  const own = useTranslations("tasting")("ownKitchen");
  const locale = useLocale() === "bn" ? "bn" : "en";
  const say = (text: Text2) => text[locale] || text.en;
  const once = useRequestKey();
  const { form, submit, errorFor, formError, busy, saved } = useActionForm({
    schema: tastingForm,
    defaultValues: { bookingId, vendorId: "", date: "", time: "", participants: "2", menuItemIds: [], note: "" },
    action: (values) => once((key) => requestTastingAction(key, values)),
    onSuccess: () => form.reset(),
  });
  const [vendorId, date, chosen] = form.watch(["vendorId", "date", "menuItemIds"]);
  const pick = (ids: string[]) => form.setValue("menuItemIds", ids, { shouldValidate: form.formState.isSubmitted });
  return (
    <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-5">
      {kitchens.length > 0 ? (
        <Controller
          control={form.control}
          name="vendorId"
          render={({ field }) => (
            <Field label={t("kitchen")} error={errorFor("vendorId")}>
              <ChoiceSelect value={field.value} onValueChange={field.onChange} options={[{ value: "", label: own }, ...kitchens.map((k) => ({ value: k.id, label: k.name }))]} />
            </Field>
          )}
        />
      ) : null}
      {bookings.length > 0 ? (
        <Controller
          control={form.control}
          name="bookingId"
          render={({ field }) => (
            <Field label={t("booking")} error={errorFor("bookingId")}>
              <ChoiceSelect
                value={field.value}
                onValueChange={field.onChange}
                options={[{ value: "", label: t("noBooking") }, ...bookings.map((b) => ({ value: b.id, label: `${say(b.event)}, ${b.number}` }))]}
              />
            </Field>
          )}
        />
      ) : null}
      <div className="grid gap-5 sm:grid-cols-2">
        <Controller
          control={form.control}
          name="date"
          render={({ field }) => (
            <Field label={t("date")} error={errorFor("date")}>
              <DatePicker value={field.value || null} onValueChange={(d) => field.onChange(d ?? "")} min={from} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="time"
          render={({ field }) => (
            <Field label={t("time")} error={errorFor("time")}>
              <TimePicker value={field.value || null} onValueChange={(v) => field.onChange(v ?? "")} minTime="08:00" maxTime="21:00" step={30} />
            </Field>
          )}
        />
      </div>
      <DayNote vendorId={vendorId} date={date} />
      <Field label={t("people")} help={t("peopleHelp", { count: MAX_TASTING_PEOPLE })} error={errorFor("participants")}>
        <Input inputMode="numeric" className="max-w-32" {...form.register("participants")} />
      </Field>
      {dishes.length > 0 ? (
        <div className="flex flex-col gap-3">
          <Field label={t("dishes")} optional help={t("dishesHelp", { count: MAX_TASTING_DISHES })} error={errorFor("menuItemIds")}>
            <Combobox
              options={dishes.filter((d) => !chosen.includes(d.id)).map((d) => ({ value: d.id, label: say(d.name) }))}
              value={null}
              onValueChange={(id) => (id && chosen.length < MAX_TASTING_DISHES ? pick([...chosen, id]) : undefined)}
              searchPlaceholder={t("findDish")}
            />
          </Field>
          <ul className="flex flex-wrap gap-2 empty:hidden">
            {chosen.map((id) => {
              const dish = dishes.find((d) => d.id === id);
              return dish ? (
                <li key={id} className="inline-flex items-center rounded-pill bg-ivory-deep pl-4">
                  {say(dish.name)}
                  <button
                    type="button"
                    onClick={() => pick(chosen.filter((x) => x !== id))}
                    aria-label={t("removeDish", { name: say(dish.name) })}
                    className="inline-flex size-11 items-center justify-center rounded-pill"
                  >
                    <XIcon className="size-4" aria-hidden="true" />
                  </button>
                </li>
              ) : null;
            })}
          </ul>
        </div>
      ) : null}
      <Field label={t("note")} optional help={t("noteHelp")} error={errorFor("note")}>
        <Textarea rows={3} {...form.register("note")} />
      </Field>
      <FormMessage>{formError}</FormMessage>
      {saved ? <FormMessage tone="success">{t("sent")}</FormMessage> : null}
      <Button type="submit" loading={busy} className="self-start">
        {t("send")}
      </Button>
    </form>
  );
}

/** What is known about the chosen day. It never gives a reason and never stops the request. */
function DayNote({ vendorId, date }: { vendorId: string; date: string }) {
  const t = useTranslations("tasting.day");
  const asked = `${vendorId} ${date}`;
  const [known, setKnown] = React.useState<{ asked: string; answer: "free" | "ask" | "taken" | "past" } | null>(null);
  React.useEffect(() => {
    if (!date) return;
    let current = true;
    void checkTastingDayAction({ vendorId, date })
      .then((result) => {
        if (current && result.ok) setKnown({ asked, answer: result.data });
      })
      .catch(() => undefined); // without a connection there is simply no answer yet
    return () => {
      current = false;
    };
  }, [asked, vendorId, date]);
  return (
    <p role="status" className="-mt-2 text-small text-charcoal-muted empty:hidden">
      {date && known?.asked === asked ? t(known.answer) : null}
    </p>
  );
}

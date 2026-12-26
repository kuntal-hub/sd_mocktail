"use client";

import { XIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { Controller, type UseFormReturn, useWatch } from "react-hook-form";
import { FormMessage } from "@/components/forms/form-message";
import { useLateActionForm } from "@/components/forms/use-late-action-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { isLocalDate, toLocalDate } from "@/core/dates";
import type { Locale } from "@/lib/i18n/routing";
import { submitQuickQuoteAction } from "../actions";
import type { PlateDish } from "../plate";
import type { QuickQuoteValues } from "../schema";
import { HiddenField, NO_CHECKS, useBotChecks } from "./bot-checks";
import { DonePanel } from "./done-panel";
import { PrivacyLine } from "./privacy-line";

export interface QuoteChoice {
  slug: string;
  name: string;
}
export interface QuoteChoices {
  eventTypes: QuoteChoice[];
  categories: QuoteChoice[];
  themes: QuoteChoice[];
  /** `category` is ticked when a visitor comes from the service's page */
  services: (QuoteChoice & { category: string })[];
  dishes: { key: PlateDish; name: string }[];
  /** from the comparison of vendors (CMP-04); `slug` is the vendor's id */
  vendors: QuoteChoice[];
}

/**
 * Quick quote (PUB-14). A link may bring choices along (?service=…&theme=…&event=…&dishes=…); they are
 * shown on the form and can be taken off again, so nothing is sent unseen.
 */
export function QuoteForm({ choices, whatsapp }: { choices: QuoteChoices; whatsapp: string }) {
  const t = useTranslations("enquiry.quote");
  const locale = useLocale() as Locale;
  const [done, setDone] = React.useState<{ number: string; phone: string } | null>(null);
  const { form, submit, formError, errorFor, busy } = useLateActionForm({
    loadSchema: () => import("../schema").then((m) => m.quickQuoteForm),
    defaultValues: {
      eventType: "",
      date: "",
      place: "",
      guests: "",
      services: [],
      service: "",
      theme: "",
      dishes: [],
      vendors: [],
      message: "",
      name: "",
      phone: "",
      email: "",
      locale,
      ...NO_CHECKS,
    },
    action: submitQuickQuoteAction,
    onSuccess: ({ number }, values) => {
      setDone({ number, phone: values.phone });
      form.reset();
      checks.startAgain();
    },
  });
  const checks = useBotChecks(form, submit);

  React.useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const known = (list: QuoteChoice[], name: string) => list.find((c) => c.slug === query.get(name))?.slug;
    const event = known(choices.eventTypes, "event");
    const theme = known(choices.themes, "theme");
    const category = known(choices.categories, "category");
    const service = choices.services.find((s) => s.slug === query.get("service"));
    const dishes = choices.dishes.filter((d) => query.get("dishes")?.split(",").includes(d.key)).map((d) => d.key);
    const vendor = known(choices.vendors, "vendor");
    const date = query.get("date") ?? "";
    if (vendor) form.setValue("vendors", [vendor]);
    if (isLocalDate(date) && date >= toLocalDate(new Date())) form.setValue("date", date);
    if (event) form.setValue("eventType", event);
    if (theme) form.setValue("theme", theme);
    if (service) form.setValue("service", service.slug);
    if (dishes.length > 0) form.setValue("dishes", dishes);
    const ticked = [category, service?.category, dishes.length > 0 ? "catering" : undefined].filter((s): s is string => Boolean(s) && choices.categories.some((c) => c.slug === s));
    if (ticked.length > 0) form.setValue("services", [...new Set(ticked)]);
  }, [choices, form]);

  if (done) {
    return (
      <DonePanel title={t("doneTitle")}>
        <p className="text-h4 font-semibold text-forest tabular-nums">{t("doneNumber", { number: done.number })}</p>
        <p>{t("doneBody", { phone: done.phone })}</p>
        <div className="flex flex-wrap gap-3">
          {whatsapp ? (
            <Button asChild>
              <a href={`https://wa.me/${whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(t("doneMessage", { number: done.number }))}`} target="_blank" rel="noreferrer">
                {t("doneWhatsapp")}
              </a>
            </Button>
          ) : null}
          <Button variant="secondary" onClick={() => setDone(null)}>
            {t("again")}
          </Button>
        </div>
      </DonePanel>
    );
  }

  return (
    <form onSubmit={checks.onSubmit} noValidate className="relative flex flex-col gap-8">
      <Brought form={form} choices={choices} />
      <Controller
        control={form.control}
        name="eventType"
        render={({ field }) => (
          <fieldset aria-describedby={errorFor("eventType") ? "event-error" : undefined}>
            <legend className="mb-3 font-medium">{t("event")}</legend>
            <div className="flex flex-wrap gap-2">
              {choices.eventTypes.map((e, i) => (
                <label
                  key={e.slug}
                  className="inline-flex min-h-11 cursor-pointer items-center rounded-pill border border-line-strong bg-white px-5 has-checked:border-forest has-checked:bg-forest has-checked:text-ivory has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--focus-ring)"
                >
                  <input
                    ref={i === 0 ? field.ref : undefined}
                    type="radio"
                    name={field.name}
                    value={e.slug}
                    checked={field.value === e.slug}
                    onChange={() => field.onChange(e.slug)}
                    className="sr-only"
                  />
                  {e.name}
                </label>
              ))}
            </div>
            <ErrorLine id="event-error">{errorFor("eventType")}</ErrorLine>
          </fieldset>
        )}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Controller
          control={form.control}
          name="date"
          render={({ field }) => (
            <Field label={t("date")} optional help={t("dateHelp")} error={errorFor("date")}>
              <DateField value={field.value} onChange={field.onChange} />
            </Field>
          )}
        />
        <Field label={t("guests")} help={t("guestsHelp")} error={errorFor("guests")}>
          <Input inputMode="numeric" autoComplete="off" {...form.register("guests")} />
        </Field>
        <Field label={t("place")} help={t("placeHelp")} error={errorFor("place")} className="sm:col-span-2">
          <Input {...form.register("place")} />
        </Field>
      </div>
      <Controller
        control={form.control}
        name="services"
        render={({ field }) => (
          <fieldset aria-describedby={errorFor("services") ? "services-error" : undefined}>
            <legend className="mb-1 font-medium">{t("services")}</legend>
            <ul className="grid gap-x-6 sm:grid-cols-2">
              {choices.categories.map((c, i) => (
                <li key={c.slug} className="flex min-h-11 items-center gap-3">
                  <Checkbox
                    ref={i === 0 ? field.ref : undefined}
                    id={`need-${c.slug}`}
                    checked={field.value.includes(c.slug)}
                    onCheckedChange={(on) => field.onChange(on === true ? [...field.value, c.slug] : field.value.filter((s) => s !== c.slug))}
                  />
                  <label htmlFor={`need-${c.slug}`} className="flex-1 py-2">
                    {c.name}
                  </label>
                </li>
              ))}
            </ul>
            <ErrorLine id="services-error">{errorFor("services")}</ErrorLine>
          </fieldset>
        )}
      />
      <Field label={t("message")} optional error={errorFor("message")}>
        <Textarea rows={4} {...form.register("message")} />
      </Field>
      <fieldset className="flex flex-col gap-5">
        <legend className="mb-3 font-display text-h4 text-forest">{t("you")}</legend>
        <Field label={t("name")} error={errorFor("name")}>
          <Input autoComplete="name" {...form.register("name")} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="phone"
            render={({ field: { onChange, ...field } }) => (
              <Field label={t("phone")} error={errorFor("phone")}>
                <PhoneInput {...field} onValueChange={(raw) => onChange(raw)} />
              </Field>
            )}
          />
          <Field label={t("email")} optional help={t("emailHelp")} error={errorFor("email")}>
            <Input type="email" autoComplete="email" {...form.register("email")} />
          </Field>
        </div>
      </fieldset>
      <HiddenField {...form.register("website")} />
      <div className="flex flex-col items-start gap-4">
        <PrivacyLine />
        <FormMessage>{formError ?? errorFor("elapsedMs") ?? errorFor("website")}</FormMessage>
        <Button type="submit" size="lg" loading={busy}>
          {t("send")}
        </Button>
      </div>
    </form>
  );
}

const never = () => () => {};
/** Today comes from the visitor's visit, not from the day the page was prepared. */
function DateField({ value, onChange, ...field }: { value: string; onChange: (value: string) => void; id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) {
  const today = React.useSyncExternalStore(never, () => toLocalDate(new Date()), () => undefined);
  return <DatePicker {...field} value={value || null} min={today} onValueChange={(v) => onChange(v ?? "")} />;
}

/** The service, theme and dishes the visitor came with, each with a button to take it off. */
function Brought({ form, choices }: { form: UseFormReturn<QuickQuoteValues>; choices: QuoteChoices }) {
  const t = useTranslations("enquiry.quote");
  const [service, theme, dishes, vendors] = useWatch({ control: form.control, name: ["service", "theme", "dishes", "vendors"] });
  const items = [
    ...choices.services.filter((s) => s.slug === service).map((s) => ({ key: "service", name: s.name, off: () => form.setValue("service", "") })),
    ...choices.themes.filter((x) => x.slug === theme).map((x) => ({ key: "theme", name: t("theme", { name: x.name }), off: () => form.setValue("theme", "") })),
    ...choices.vendors.filter((v) => vendors.includes(v.slug)).map((v) => ({ key: v.slug, name: v.name, off: () => form.setValue("vendors", vendors.filter((id) => id !== v.slug)) })),
    ...choices.dishes
      .filter((d) => dishes.includes(d.key))
      .map((d) => ({ key: d.key, name: d.name, off: () => form.setValue("dishes", dishes.filter((k) => k !== d.key)) })),
  ];
  if (items.length === 0) return null;
  return (
    <section aria-label={t("chosen")} className="rounded-panel border border-line bg-white p-5">
      <h2 className="font-medium">{t("chosen")}</h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {items.map((i) => (
          <li key={i.key} className="inline-flex items-center rounded-pill bg-ivory-deep pl-4">
            {i.name}
            <button type="button" onClick={i.off} aria-label={t("remove", { name: i.name })} className="inline-flex size-11 items-center justify-center rounded-pill">
              <XIcon className="size-4" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ErrorLine({ id, children }: { id: string; children?: string }) {
  return children ? (
    <p id={id} role="alert" className="mt-1.5 text-small font-medium text-danger">
      {children}
    </p>
  ) : null;
}

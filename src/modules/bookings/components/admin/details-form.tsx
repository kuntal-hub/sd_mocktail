"use client";

import { PlusIcon, XIcon } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { ChoiceSelect, DateField } from "@/components/admin/fields";
import { FormEnd, useOwnerForm } from "@/components/admin/owner-form";
import { Button, IconButton } from "@/components/ui/button";
import { TimePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { saveCaseDetailsAction } from "../../actions";
import { FULFILMENT_NAMES } from "../../constants";
import type { CaseChoices, CaseRecord } from "../../queries";
import { caseDetails, type CaseDetailsForm } from "../../schema";

const FULFILMENTS = [
  { value: "in_house", label: FULFILMENT_NAMES.in_house },
  { value: "vendor", label: FULFILMENT_NAMES.vendor },
] as const;

/** What the event is, as far as it is known. The request as the customer sent it stays unchanged. */
export function DetailsForm({ booking, choices }: { booking: CaseRecord; choices: CaseChoices }) {
  const { form, submit, bind, errorFor, formError, invalid, busy } = useOwnerForm({
    schema: caseDetails,
    values: {
      id: booking.id,
      version: booking.version,
      eventTypeId: booking.eventTypeId,
      eventDate: booking.eventDate ?? "",
      startTime: booking.startTime ?? "",
      endTime: booking.endTime ?? "",
      place: booking.place,
      guestCount: booking.guestCount ? String(booking.guestCount) : "",
      zoneId: booking.zoneId,
      services: booking.services.map((s) => ({ categoryId: s.categoryId, serviceId: s.serviceId, fulfilment: s.fulfilment ?? "" })),
    } satisfies CaseDetailsForm,
    action: saveCaseDetailsAction,
    // The page gives the saved booking a fresh form, so a message inside this one would vanish.
    onSuccess: () => toast.success("Event details saved."),
  });
  const services = bind("services");
  const start = bind("startTime");
  const end = bind("endTime");
  const change = (index: number, part: Partial<CaseDetailsForm["services"][number]>) =>
    services.onValueChange(services.value.map((s, i) => (i === index ? { ...s, ...part } : s)));
  const unused = choices.categories.filter((c) => !services.value.some((s) => s.categoryId === c.id));
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <Field label="Event" error={errorFor("eventTypeId")}>
        <ChoiceSelect {...bind("eventTypeId")} choices={choices.eventTypes.map((e) => ({ value: e.id, label: e.name.en }))} />
      </Field>
      <DateField label="Event date" help="Leave it empty while the date is not fixed." error={errorFor("eventDate")} {...bind("eventDate")} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Starts at" optional error={errorFor("startTime")}>
          <TimePicker value={start.value || null} onValueChange={(v) => start.onValueChange(v ?? "")} />
        </Field>
        <Field label="Ends at" optional help="Earlier than the start means the next day." error={errorFor("endTime")}>
          <TimePicker value={end.value || null} onValueChange={(v) => end.onValueChange(v ?? "")} />
        </Field>
      </div>
      <Field label="Place" error={errorFor("place")}>
        <Input {...form.register("place")} />
      </Field>
      <Field label="Transport zone" optional help="Used for the transport charge in a quotation." error={errorFor("zoneId")}>
        <ChoiceSelect {...bind("zoneId")} none="Not chosen" choices={choices.zones.map((z) => ({ value: z.id, label: z.name.en }))} />
      </Field>
      <Field label="Guests" error={errorFor("guestCount")}>
        <Input inputMode="numeric" className="max-w-40" {...form.register("guestCount")} />
      </Field>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1.5 font-medium">Services and who does them</legend>
        <ul className="flex flex-col gap-3">
          {services.value.map((s, i) => {
            const category = choices.categories.find((c) => c.id === s.categoryId);
            const name = category?.name.en ?? booking.services.find((x) => x.categoryId === s.categoryId)?.name ?? "Service";
            const options = choices.services.filter((x) => x.categoryId === s.categoryId);
            return (
              <li key={s.categoryId} className="grid gap-3 rounded-panel border border-line bg-white p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <Field label={name}>
                  <ChoiceSelect
                    value={s.serviceId}
                    none="No exact service yet"
                    onValueChange={(serviceId) =>
                      change(i, { serviceId, fulfilment: s.fulfilment || (options.find((o) => o.id === serviceId)?.fulfilment ?? "") })
                    }
                    choices={options.map((o) => ({ value: o.id, label: o.name.en }))}
                  />
                </Field>
                <Field label="Done by">
                  <ChoiceSelect
                    value={s.fulfilment}
                    none="Not decided"
                    onValueChange={(fulfilment) => change(i, { fulfilment })}
                    choices={FULFILMENTS}
                  />
                </Field>
                <IconButton
                  type="button"
                  variant="quiet"
                  label={`Remove ${name}`}
                  onClick={() => services.onValueChange(services.value.filter((_, j) => j !== i))}
                >
                  <XIcon aria-hidden="true" />
                </IconButton>
              </li>
            );
          })}
        </ul>
        {unused.length > 0 ? <AddService options={unused.map((c) => ({ value: c.id, label: c.name.en }))} onAdd={(categoryId) => services.onValueChange([...services.value, { categoryId, serviceId: "", fulfilment: "" }])} /> : null}
        {errorFor("services") ? (
          <p role="alert" className="text-small font-medium text-danger">
            {errorFor("services")}
          </p>
        ) : null}
      </fieldset>
      <FormEnd label="Save event details" busy={busy} invalid={invalid} formError={formError} />
    </form>
  );
}

function AddService({ options, onAdd }: { options: { value: string; label: string }[]; onAdd: (id: string) => void }) {
  const [chosen, setChosen] = React.useState("");
  return (
    <div className="flex items-end gap-3">
      <Field label="Another service" optional className="flex-1">
        <ChoiceSelect value={options.some((o) => o.value === chosen) ? chosen : ""} onValueChange={setChosen} choices={options} />
      </Field>
      <Button
        type="button"
        variant="secondary"
        disabled={!options.some((o) => o.value === chosen)}
        onClick={() => {
          onAdd(chosen);
          setChosen("");
        }}
      >
        <PlusIcon aria-hidden="true" />
        Add
      </Button>
    </div>
  );
}

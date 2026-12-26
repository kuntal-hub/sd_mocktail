"use client";

import { Controller } from "react-hook-form";
import { useQuickAction } from "@/components/admin/fields";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/core/dates";
import { blockDaysAction, openDayAction } from "../../actions";
import type { BlockedDay } from "../../availability";
import { blockedDays } from "../../schema";

/** Days on which the owner takes no more events (IMP-12). Customers never read the reason. */
export function BlockedDays({ days, today }: { days: BlockedDay[]; today: string }) {
  const { run, busy: opening } = useQuickAction();
  const blank = { from: "", to: "", reason: "" };
  const { form, submit, errorFor, formError, busy } = useActionForm({
    schema: blockedDays,
    defaultValues: blank,
    action: blockDaysAction,
    onSuccess: () => form.reset(blank),
  });
  return (
    <div className="flex flex-col gap-6">
      {days.length > 0 ? (
        <ul className="divide-y divide-line rounded-panel border border-line bg-white">
          {days.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-4 px-4 py-2">
              <span className="wrap-anywhere">
                {formatDate(d.date, "en", "full")}
                {d.reason ? <span className="text-charcoal-muted">, {d.reason}</span> : null}
              </span>
              <Button size="sm" variant="quiet" disabled={opening} aria-label={`Open ${formatDate(d.date, "en")} again`} onClick={() => run(() => openDayAction(d.id), "The day is open again.")}>
                Open again
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-charcoal-muted">No day is closed.</p>
      )}
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="from"
            render={({ field }) => (
              <Field label="Closed on" error={errorFor("from")}>
                <DatePicker value={field.value || null} onValueChange={(d) => field.onChange(d ?? "")} min={today} />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="to"
            render={({ field }) => (
              <Field label="Until" optional error={errorFor("to")}>
                <DatePicker value={field.value || null} onValueChange={(d) => field.onChange(d ?? "")} min={form.watch("from") || today} />
              </Field>
            )}
          />
        </div>
        <Field label="Reason" optional help="Only you see this." error={errorFor("reason")}>
          <Input {...form.register("reason")} />
        </Field>
        <FormMessage>{formError}</FormMessage>
        <Button type="submit" variant="secondary" loading={busy} className="self-start">
          Close these days
        </Button>
      </form>
    </div>
  );
}

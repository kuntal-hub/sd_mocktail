"use client";

import { useRouter } from "next/navigation";
import { Controller } from "react-hook-form";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { useVersionedSave } from "@/components/forms/use-versioned-save";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/toggle-group";
import { Textarea } from "@/components/ui/textarea";
import { savePartnerAction } from "../../actions";
import type { PartnerRecord } from "../../queries";
import { partnerForm } from "../../schema";

/** Adds a partner, or changes one (PTR-01). */
export function PartnerForm({ partner }: { partner?: PartnerRecord }) {
  const router = useRouter();
  const save = useVersionedSave(partner?.version ?? 0);
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: partnerForm,
    defaultValues: {
      id: partner?.id ?? "",
      name: partner?.name ?? "",
      phone: partner?.phone ?? "",
      email: partner?.email ?? "",
      joinedOn: partner?.joinedOn ?? "",
      active: partner?.active ?? true,
      notes: partner?.notes ?? "",
      version: partner?.version ?? 0,
    },
    action: (values) => save((version) => savePartnerAction({ ...values, version })),
    onSuccess: (id) => {
      if (!partner) router.push(`/admin/partners/${id}`);
    },
  });
  return (
    <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-5">
      {saved && partner ? <FormMessage tone="success">Saved.</FormMessage> : null}
      <Field label="Name" error={errorFor("name")}>
        <Input autoComplete="off" {...form.register("name")} />
      </Field>
      <Controller
        control={form.control}
        name="phone"
        render={({ field: { onChange, ...field } }) => (
          <Field label="Mobile number" optional error={errorFor("phone")}>
            <PhoneInput {...field} onValueChange={(raw) => onChange(raw)} />
          </Field>
        )}
      />
      <Field label="Email" optional error={errorFor("email")}>
        <Input type="email" autoComplete="off" {...form.register("email")} />
      </Field>
      <Controller
        control={form.control}
        name="joinedOn"
        render={({ field }) => (
          <Field label="Partner since" error={errorFor("joinedOn")}>
            <DatePicker value={field.value || null} onValueChange={(d) => field.onChange(d ?? "")} />
          </Field>
        )}
      />
      {partner ? (
        <Controller
          control={form.control}
          name="active"
          render={({ field }) => (
            <div className="flex flex-col gap-1.5">
              <SegmentedControl
                aria-label="Is this person a partner now?"
                className="self-start"
                value={field.value ? "yes" : "no"}
                onValueChange={(v) => field.onChange(v === "yes")}
              >
                <SegmentedControlItem value="yes">Active</SegmentedControlItem>
                <SegmentedControlItem value="no">Has left</SegmentedControlItem>
              </SegmentedControl>
              <p className="text-small text-charcoal-muted">
                Someone who has left keeps their history. You can still pay out their balance.
              </p>
            </div>
          )}
        />
      ) : null}
      <Field label="Notes" optional error={errorFor("notes")}>
        <Textarea rows={3} {...form.register("notes")} />
      </Field>
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" loading={busy} className="self-start">
        {partner ? "Save changes" : "Add partner"}
      </Button>
    </form>
  );
}

"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { Controller } from "react-hook-form";
import { FormMessage } from "@/components/forms/form-message";
import { ServiceChoice } from "@/components/forms/service-choice";
import { useActionForm } from "@/components/forms/use-action-form";
import { useVersionedSave } from "@/components/forms/use-versioned-save";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Textarea } from "@/components/ui/textarea";
import { localPhone } from "@/core/validation";
import { saveVendorAction } from "../../actions";
import type { VendorRecord } from "../../queries";
import { vendorRecord } from "../../schema";

/** Adds a vendor, or changes one (ADM-02.b). */
export function VendorForm({ vendor }: { vendor?: VendorRecord }) {
  const router = useRouter();
  const [saved, setSaved] = React.useState(false);
  const save = useVersionedSave(vendor?.version ?? 0);
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: vendorRecord,
    defaultValues: {
      id: vendor?.id ?? "",
      businessName: vendor?.businessName ?? "",
      contactPerson: vendor?.contactPerson ?? "",
      phone: localPhone(vendor?.phone ?? ""),
      email: vendor?.email ?? "",
      serviceKeys: vendor?.serviceKeys ?? [],
      areaNotes: vendor?.areaNotes ?? "",
      ownerNotes: vendor?.ownerNotes ?? "",
      version: vendor?.version ?? 0,
    },
    action: (values) => {
      setSaved(false);
      return save((version) => saveVendorAction({ ...values, version }));
    },
    onSuccess: (newId) => {
      if (vendor) setSaved(true);
      else router.push(`/admin/vendors/${newId}`);
    },
  });
  return (
    <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-5">
      {saved ? <FormMessage tone="success">Saved.</FormMessage> : null}
      <FormMessage>{formError}</FormMessage>
      <Field label="Business name" error={errorFor("businessName")}>
        <Input {...form.register("businessName")} />
      </Field>
      <Field label="Contact person" error={errorFor("contactPerson")}>
        <Input {...form.register("contactPerson")} />
      </Field>
      <Controller
        control={form.control}
        name="phone"
        render={({ field: { onChange, ...field } }) => (
          <Field label="Mobile number" error={errorFor("phone")}>
            <PhoneInput {...field} onValueChange={(raw) => onChange(raw)} />
          </Field>
        )}
      />
      <Field
        label="Email"
        optional={!vendor?.registered}
        help={
          vendor?.registered
            ? "They sign in with this address, so it cannot be changed here."
            : "If they register later with this address, they get this record and its status."
        }
        error={errorFor("email")}
      >
        <Input
          type="email"
          readOnly={vendor?.registered}
          className={vendor?.registered ? "bg-ivory-deep" : undefined}
          {...form.register("email")}
        />
      </Field>
      <Controller
        control={form.control}
        name="serviceKeys"
        render={({ field }) => (
          <ServiceChoice
            legend="Services they provide"
            value={field.value}
            onChange={field.onChange}
            error={errorFor("serviceKeys")}
          />
        )}
      />
      <Field label="Areas they serve" optional error={errorFor("areaNotes")}>
        <Textarea rows={3} {...form.register("areaNotes")} />
      </Field>
      <Field label="Your notes" optional help="Only you see this." error={errorFor("ownerNotes")}>
        <Textarea rows={4} {...form.register("ownerNotes")} />
      </Field>
      <Button type="submit" loading={busy} className="self-start">
        {vendor ? "Save changes" : "Add vendor"}
      </Button>
    </form>
  );
}

"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { Controller } from "react-hook-form";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm, useErrorText } from "@/components/forms/use-action-form";
import { useRequestKey } from "@/components/forms/use-request-key";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import { FileUpload } from "@/components/ui/file-upload";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { MEDIA_PURPOSES } from "@/core/media";
import { shrinkPhoto } from "@/modules/media/components/shrink-photo";
import { uploadFile } from "@/modules/media/components/upload-file";
import { submitPaymentAction } from "../actions";
import { paidForm } from "../schema";

/** Phones make large screenshots; they are made smaller here before they are sent. */
const MAX_PICK_BYTES = 25_000_000;

type FieldProps = { id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean };

function ProofField({ value, onChange, ...field }: FieldProps & { value: string; onChange: (assetId: string) => void }) {
  const t = useTranslations("payment.paid");
  const text = useErrorText();
  const [name, setName] = React.useState("");
  if (value) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-4 rounded-panel border border-line bg-white py-2 pr-2 pl-4">
        <span role="status" className="min-w-0 wrap-anywhere">
          {t("ready", { name })}
        </span>
        <Button type="button" variant="quiet" size="sm" onClick={() => onChange("")}>
          {t("another")}
        </Button>
      </div>
    );
  }
  return (
    <FileUpload
      {...field}
      accept={[...MEDIA_PURPOSES.payment_proof.types]}
      typesLabel={t("types")}
      maxBytes={MAX_PICK_BYTES}
      upload={async (file, onProgress, signal) => {
        const picture = await shrinkPhoto(file);
        if (!picture) throw new Error(t("unreadable"));
        const key = await uploadFile("payment_proof", picture, text, onProgress, signal);
        return { key, name: file.name, size: picture.size };
      }}
      onUploaded={(file) => {
        setName(file.name);
        onChange(file.key);
      }}
    />
  );
}

/** "I have paid" (PAY-03). It is a message to the owner: nothing counts until they have checked it. */
export function PaidForm({ bookingId, amountPaise, today }: { bookingId: string; amountPaise: number | null; today: string }) {
  const t = useTranslations("payment.paid");
  const once = useRequestKey();
  const blank = { bookingId, amount: null, paidOn: today, reference: "", proofAssetId: "" };
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: paidForm,
    defaultValues: { ...blank, amount: amountPaise },
    action: (values) => once((key) => submitPaymentAction(key, values)),
    onSuccess: () => form.reset(blank),
  });
  return (
    <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-5">
      {saved ? <FormMessage tone="success">{t("sent")}</FormMessage> : null}
      <div className="grid gap-5 sm:grid-cols-2">
        <Controller
          control={form.control}
          name="amount"
          render={({ field: { onChange, ...field } }) => (
            <Field label={t("amount")} error={errorFor("amount")}>
              <MoneyInput {...field} onValueChange={onChange} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="paidOn"
          render={({ field }) => (
            <Field label={t("date")} error={errorFor("paidOn")}>
              <DatePicker value={field.value || null} onValueChange={(d) => field.onChange(d ?? "")} max={today} />
            </Field>
          )}
        />
      </div>
      <Field label={t("reference")} help={t("referenceHelp")} error={errorFor("reference")}>
        <Input autoComplete="off" {...form.register("reference")} />
      </Field>
      <Controller
        control={form.control}
        name="proofAssetId"
        render={({ field }) => (
          <Field label={t("proof")} optional help={t("proofHelp")} error={errorFor("proofAssetId")}>
            <ProofField value={field.value} onChange={field.onChange} />
          </Field>
        )}
      />
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" loading={busy} className="self-start">
        {t("send")}
      </Button>
    </form>
  );
}

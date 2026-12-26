"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm, useErrorText } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { whatsappShareLink } from "@/core/share";
import { enterCodeAction, giveCodeAction } from "../actions";
import { codeForm } from "../schema";

/** The customer's code with ways to pass it on; made when they first ask for it. */
export function MyCode({ code, message }: { code: string | null; message: string }) {
  const t = useTranslations("referral");
  const text = useErrorText();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [note, setNote] = React.useState("");
  if (!code) {
    return (
      <div className="flex flex-col items-start gap-3">
        <Button
          loading={busy}
          onClick={async () => {
            setBusy(true);
            const result = await giveCodeAction().catch(() => null);
            setBusy(false);
            setError(result?.ok ? null : text(result ? result.error : { messageKey: "errors.offline" }));
          }}
        >
          {t("getCode")}
        </Button>
        <FormMessage>{error}</FormMessage>
      </div>
    );
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setNote(t("copied"));
    } catch {
      setNote(t("copyYourself"));
    }
  }
  return (
    <div className="flex flex-col gap-4 rounded-panel border border-line bg-white p-4 sm:p-6">
      <div>
        <p className="text-small text-charcoal-muted">{t("yourCode")}</p>
        <p className="text-h3 font-semibold tracking-widest text-forest select-all">{code}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <a href={whatsappShareLink(message)} target="_blank" rel="noreferrer" onClick={() => setNote(t("opened"))}>
            {t("whatsapp")}
          </a>
        </Button>
        <Button variant="secondary" onClick={copy}>
          {t("copy")}
        </Button>
      </div>
      <p role="status" className="text-small text-charcoal-muted empty:hidden">
        {note}
      </p>
    </div>
  );
}

/** "A friend told me about you": once, before the first booking. */
export function EnterCode() {
  const t = useTranslations("referral");
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({ schema: codeForm, defaultValues: { code: "" }, action: enterCodeAction });
  if (saved) return <FormMessage tone="success">{t("entered")}</FormMessage>;
  return (
    <form onSubmit={submit} noValidate className="flex max-w-md flex-col gap-4">
      <Field label={t("friendCode")} error={errorFor("code")}>
        <Input autoComplete="off" autoCapitalize="characters" maxLength={12} className="uppercase" {...form.register("code")} />
      </Field>
      {formError ? <FormMessage>{formError}</FormMessage> : null}
      <Button type="submit" variant="secondary" loading={busy} className="self-start">
        {t("send")}
      </Button>
    </form>
  );
}

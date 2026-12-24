"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { FormMessage } from "@/components/forms/form-message";
import { PasswordInput } from "@/components/forms/password-input";
import { useActionForm, useErrorText } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { changePasswordAction, signOutOthersAction } from "../actions";
import { ownerPasswordChange, passwordChange } from "../schema";

/** Change password and sign out elsewhere (CUS-03, ADM-04). Used by all three panels. */
export function AccountSecurity({ owner = false }: { owner?: boolean }) {
  return (
    <div className="flex flex-col gap-8">
      <ChangePassword owner={owner} />
      <OtherDevices />
    </div>
  );
}

function ChangePassword({ owner }: { owner: boolean }) {
  const t = useTranslations("account.security");
  const f = useTranslations("auth.fields");
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: owner ? ownerPasswordChange : passwordChange,
    defaultValues: { currentPassword: "", newPassword: "" },
    action: changePasswordAction,
    onSuccess: () => form.reset(),
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {saved ? <FormMessage tone="success">{t("changed")}</FormMessage> : null}
      <FormMessage>{formError}</FormMessage>
      <Field label={t("current")} error={errorFor("currentPassword")}>
        <PasswordInput autoComplete="current-password" {...form.register("currentPassword")} />
      </Field>
      <Field label={f("newPassword")} help={owner ? t("ownerHint") : f("passwordHint")} error={errorFor("newPassword")}>
        <PasswordInput autoComplete="new-password" {...form.register("newPassword")} />
      </Field>
      <Button type="submit" loading={busy} className="self-start">
        {t("change")}
      </Button>
    </form>
  );
}

function OtherDevices() {
  const t = useTranslations("account.security");
  const text = useErrorText();
  const [busy, start] = React.useTransition();
  const [message, setMessage] = React.useState<{ tone: "success" | "error"; text: string } | null>(null);
  return (
    <div className="flex flex-col items-start gap-3">
      <h3 className="font-medium">{t("othersTitle")}</h3>
      <p className="text-charcoal-muted">{t("othersBody")}</p>
      {message ? <FormMessage tone={message.tone}>{message.text}</FormMessage> : null}
      <Button
        variant="secondary"
        loading={busy}
        onClick={() =>
          start(async () => {
            const result = await signOutOthersAction().catch(() => null);
            if (result?.ok) setMessage({ tone: "success", text: t("othersDone", { count: result.data }) });
            else setMessage({ tone: "error", text: text(result ? result.error : { messageKey: "errors.offline" }) });
          })
        }
      >
        {t("others")}
      </Button>
    </div>
  );
}

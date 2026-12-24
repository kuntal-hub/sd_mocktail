"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { FormMessage } from "@/components/forms/form-message";
import { CodeInput, PasswordInput } from "@/components/forms/password-input";
import { useActionForm, useErrorText } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/toggle-group";
import { Link } from "@/lib/i18n/navigation";
import {
  resendRegistrationCodeAction,
  resetPasswordAction,
  sendResetCodeAction,
  sendSignInCodeAction,
  signInAction,
  signInWithCodeAction,
  verifyRegistrationAction,
} from "../actions";
import { codeForm, codeSignIn, emailForm, passwordReset, passwordSignIn } from "../schema";

/** Sign in with a password or an emailed code (CUS-02). The typed email moves between the two. */
export function SignInForm({ next, changed }: { next?: string; changed?: boolean }) {
  const t = useTranslations("auth.login");
  const [method, setMethod] = React.useState("password");
  const [email, setEmail] = React.useState("");
  return (
    <div className="flex flex-col gap-6">
      {changed ? <FormMessage tone="success">{t("passwordChanged")}</FormMessage> : null}
      <SegmentedControl value={method} onValueChange={setMethod} aria-label={t("methodLabel")} className="self-start">
        <SegmentedControlItem value="password">{t("withPassword")}</SegmentedControlItem>
        <SegmentedControlItem value="code">{t("withCode")}</SegmentedControlItem>
      </SegmentedControl>
      {method === "password" ? (
        <PasswordForm next={next} email={email} onEmail={setEmail} />
      ) : (
        <EmailCodeForm next={next} email={email} onEmail={setEmail} />
      )}
    </div>
  );
}

interface StepProps {
  next?: string;
  email: string;
  onEmail: (email: string) => void;
}

function PasswordForm({ next, email, onEmail }: StepProps) {
  const t = useTranslations("auth");
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: passwordSignIn,
    defaultValues: { email, password: "" },
    action: (values) => signInAction(values, next),
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <FormMessage>{formError}</FormMessage>
      <Field label={t("fields.email")} error={errorFor("email")}>
        <Input
          type="email"
          autoComplete="email"
          {...form.register("email", { onChange: (e: { target: { value: string } }) => onEmail(e.target.value) })}
        />
      </Field>
      <Field label={t("fields.password")} error={errorFor("password")}>
        <PasswordInput autoComplete="current-password" {...form.register("password")} />
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="submit" size="lg" loading={busy}>
          {t("login.submit")}
        </Button>
        <Link
          href="/forgot-password"
          className="inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4"
        >
          {t("login.forgot")}
        </Link>
      </div>
    </form>
  );
}

function EmailCodeForm({ next, email, onEmail }: StepProps) {
  const [sentTo, setSentTo] = React.useState<string | null>(null);
  return sentTo ? (
    <EnterCode next={next} email={sentTo} onBack={() => setSentTo(null)} />
  ) : (
    <AskForCode
      email={email}
      onSent={(to) => {
        onEmail(to);
        setSentTo(to);
      }}
    />
  );
}

function AskForCode({ email, onSent }: { email: string; onSent: (email: string) => void }) {
  const t = useTranslations("auth");
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: emailForm,
    defaultValues: { email },
    action: sendSignInCodeAction,
    onSuccess: (_, values) => onSent(values.email.trim()),
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <FormMessage>{formError}</FormMessage>
      <Field label={t("fields.email")} error={errorFor("email")}>
        <Input type="email" autoComplete="email" {...form.register("email")} />
      </Field>
      <Button type="submit" size="lg" loading={busy} className="self-start">
        {t("login.sendCode")}
      </Button>
    </form>
  );
}

function EnterCode({ next, email, onBack }: { next?: string; email: string; onBack: () => void }) {
  const t = useTranslations("auth");
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: codeSignIn,
    defaultValues: { email, code: "" },
    action: (values) => signInWithCodeAction(values, next),
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <FormMessage tone="success">{t("login.codeSent", { email })}</FormMessage>
      <FormMessage>{formError}</FormMessage>
      <Field label={t("fields.code")} error={errorFor("code")}>
        <CodeInput {...form.register("code")} />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" loading={busy}>
          {t("login.submit")}
        </Button>
        <Button variant="quiet" onClick={onBack} type="button">
          {t("login.changeEmail")}
        </Button>
      </div>
    </form>
  );
}

/** Forgot password: ask for a code, then set the new password with it. */
export function ForgotPasswordForm() {
  const [sentTo, setSentTo] = React.useState<string | null>(null);
  return sentTo ? <SetNewPassword email={sentTo} /> : <AskForReset onSent={setSentTo} />;
}

function AskForReset({ onSent }: { onSent: (email: string) => void }) {
  const t = useTranslations("auth");
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: emailForm,
    defaultValues: { email: "" },
    action: sendResetCodeAction,
    onSuccess: (_, values) => onSent(values.email.trim()),
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <FormMessage>{formError}</FormMessage>
      <Field label={t("fields.email")} error={errorFor("email")}>
        <Input type="email" autoComplete="email" {...form.register("email")} />
      </Field>
      <Button type="submit" size="lg" loading={busy} className="self-start">
        {t("forgot.submitEmail")}
      </Button>
    </form>
  );
}

function SetNewPassword({ email }: { email: string }) {
  const t = useTranslations("auth");
  const locale = useLocale();
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: passwordReset,
    defaultValues: { email, code: "", password: "" },
    action: (values) => resetPasswordAction(values, locale),
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <FormMessage tone="success">{t("forgot.sent", { email })}</FormMessage>
      <FormMessage>{formError}</FormMessage>
      <Field label={t("fields.code")} error={errorFor("code")}>
        <CodeInput {...form.register("code")} />
      </Field>
      <Field label={t("fields.newPassword")} help={t("fields.passwordHint")} error={errorFor("password")}>
        <PasswordInput autoComplete="new-password" {...form.register("password")} />
      </Field>
      <Button type="submit" size="lg" loading={busy} className="self-start">
        {t("forgot.submit")}
      </Button>
    </form>
  );
}

/** The last step of registering: the emailed code (D-092). */
export function VerifyEmailForm() {
  const t = useTranslations("auth");
  const locale = useLocale();
  const text = useErrorText();
  const [resent, setResent] = React.useState(false);
  const [sending, startSending] = React.useTransition();
  const { form, submit, formError, setFormError, errorFor, busy } = useActionForm({
    schema: codeForm,
    defaultValues: { code: "" },
    action: (values) => verifyRegistrationAction(values, locale),
  });

  const resend = () =>
    startSending(async () => {
      setResent(false);
      setFormError(null);
      const result = await resendRegistrationCodeAction().catch(() => null);
      if (result?.ok) {
        form.reset({ code: "" });
        setResent(true);
      } else {
        setFormError(text(result ? result.error : { messageKey: "errors.offline" }));
      }
    });

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {resent ? <FormMessage tone="success">{t("verify.resent")}</FormMessage> : null}
      <FormMessage>{formError}</FormMessage>
      <Field label={t("fields.code")} help={t("verify.spamHint")} error={errorFor("code")}>
        <CodeInput {...form.register("code")} />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" loading={busy}>
          {t("verify.submit")}
        </Button>
        <Button type="button" variant="quiet" onClick={resend} loading={sending}>
          {t("verify.resend")}
        </Button>
      </div>
    </form>
  );
}

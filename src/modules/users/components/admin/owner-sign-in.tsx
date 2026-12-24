"use client";

import * as React from "react";
import { FormMessage } from "@/components/forms/form-message";
import { CodeInput, PasswordInput } from "@/components/forms/password-input";
import { useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ownerSignInAction, ownerTwoFactorAction } from "../../actions";
import { passwordSignIn, twoFactorForm } from "../../schema";

export function OwnerSignInForm({ next }: { next?: string }) {
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: passwordSignIn,
    defaultValues: { email: "", password: "" },
    action: (values) => ownerSignInAction(values, next),
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <FormMessage>{formError}</FormMessage>
      <Field label="Email" error={errorFor("email")}>
        <Input type="email" autoComplete="username" {...form.register("email")} />
      </Field>
      <Field label="Password" error={errorFor("password")}>
        <PasswordInput autoComplete="current-password" {...form.register("password")} />
      </Field>
      <Button type="submit" size="lg" loading={busy}>
        Sign in
      </Button>
    </form>
  );
}

export function OwnerTwoFactorForm() {
  const [recovery, setRecovery] = React.useState(false);
  return (
    <div className="flex flex-col gap-4">
      <CodeStep key={String(recovery)} recovery={recovery} />
      <Button type="button" variant="quiet" onClick={() => setRecovery((r) => !r)} className="self-start">
        {recovery ? "Use a code from the app" : "I do not have my phone"}
      </Button>
    </div>
  );
}

function CodeStep({ recovery }: { recovery: boolean }) {
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: twoFactorForm,
    defaultValues: { code: "", recovery },
    action: ownerTwoFactorAction,
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <FormMessage>{formError}</FormMessage>
      {recovery ? (
        <Field label="Recovery code" help="One of the codes you saved. Each works once." error={errorFor("code")}>
          <Input autoComplete="off" {...form.register("code")} />
        </Field>
      ) : (
        <Field label="6-digit code" help="From the authenticator app on your phone." error={errorFor("code")}>
          <CodeInput {...form.register("code")} />
        </Field>
      )}
      <Button type="submit" size="lg" loading={busy}>
        Continue
      </Button>
    </form>
  );
}

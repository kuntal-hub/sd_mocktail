"use client";

import * as React from "react";
import { toast } from "sonner";
import { FormMessage } from "@/components/forms/form-message";
import { CodeInput, PasswordInput } from "@/components/forms/password-input";
import { useActionForm } from "@/components/forms/use-action-form";
import { StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import type { Result } from "@/core/result";
import {
  confirmTwoFactorAction,
  newRecoveryCodesAction,
  startTwoFactorAction,
  stopTwoFactorAction,
  type TwoFactorSetup,
} from "../../actions";
import { codeForm, passwordConfirm } from "../../schema";

/**
 * Two-step sign-in (IMP-13). The recovery codes stay on screen until the owner says they are saved,
 * also after the page itself has learned that two-step sign-in is on.
 */
export function TwoStep({ enabled, codesLeft }: { enabled: boolean; codesLeft: number }) {
  const [codes, setCodes] = React.useState<string[] | null>(null);
  const [setup, setSetup] = React.useState<TwoFactorSetup | null>(null);
  const [task, setTask] = React.useState<"start" | "codes" | "stop" | null>(null);
  const stop = () => {
    setTask(null);
    setSetup(null);
  };
  const showCodes = (list: string[]) => {
    stop();
    setCodes(list);
  };

  if (codes) return <RecoveryCodes codes={codes} onSaved={() => setCodes(null)} />;
  if (setup && !enabled) return <ConfirmApp setup={setup} onDone={showCodes} onCancel={stop} />;
  if (task === "start") {
    return <PasswordStep button="Continue" action={startTwoFactorAction} onDone={setSetup} onCancel={stop} />;
  }
  if (task === "codes") {
    return (
      <PasswordStep
        note="The codes you saved before will stop working."
        button="Make new codes"
        action={newRecoveryCodesAction}
        onDone={showCodes}
        onCancel={stop}
      />
    );
  }
  if (task === "stop") {
    return (
      <PasswordStep
        note="After this, your password alone opens the owner panel."
        button="Switch off"
        action={stopTwoFactorAction}
        onDone={stop}
        onCancel={stop}
      />
    );
  }
  if (!enabled) {
    return (
      <div className="flex flex-col items-start gap-4">
        <StatusPill tone="warning">Off</StatusPill>
        <p>You need an authenticator app on your phone, such as Google Authenticator or Microsoft Authenticator.</p>
        <Button onClick={() => setTask("start")}>Set up two-step sign-in</Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-start gap-4">
      <StatusPill tone="success">On</StatusPill>
      <p>
        {codesLeft === 0
          ? "You have no recovery codes left. Make new ones now, in case you lose your phone."
          : `${codesLeft} recovery ${codesLeft === 1 ? "code" : "codes"} left.`}
      </p>
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" onClick={() => setTask("codes")}>
          Make new recovery codes
        </Button>
        <Button variant="quiet" onClick={() => setTask("stop")}>
          Switch off
        </Button>
      </div>
    </div>
  );
}

function PasswordStep<T>({
  note,
  button,
  action,
  onDone,
  onCancel,
}: {
  note?: string;
  button: string;
  action: (input: unknown) => Promise<Result<T>>;
  onDone: (data: T) => void;
  onCancel: () => void;
}) {
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: passwordConfirm,
    defaultValues: { currentPassword: "" },
    action,
    onSuccess: onDone,
  });
  // The button that was just pressed is gone, so the keyboard goes to the field that replaced it.
  const { setFocus } = form;
  React.useEffect(() => setFocus("currentPassword"), [setFocus]);
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <FormMessage>{formError}</FormMessage>
      {note ? <p>{note}</p> : null}
      <Field label="Your password" error={errorFor("currentPassword")}>
        <PasswordInput autoComplete="current-password" {...form.register("currentPassword")} />
      </Field>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={busy}>
          {button}
        </Button>
        <Button type="button" variant="quiet" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function ConfirmApp({
  setup,
  onDone,
  onCancel,
}: {
  setup: TwoFactorSetup;
  onDone: (codes: string[]) => void;
  onCancel: () => void;
}) {
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: codeForm,
    defaultValues: { code: "" },
    action: confirmTwoFactorAction,
    onSuccess: onDone,
  });
  const { size, path } = setup.qr;
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <FormMessage>{formError}</FormMessage>
      <p>Open the authenticator app, add an account and scan this picture.</p>
      {/* The white edge of 4 squares is part of a QR code; phones need it. */}
      <svg
        role="img"
        aria-label="QR code for the authenticator app"
        viewBox={`-4 -4 ${size + 8} ${size + 8}`}
        shapeRendering="crispEdges"
        className="w-56 max-w-full rounded-panel border border-line bg-white text-black"
      >
        <path d={path} fill="currentColor" />
      </svg>
      <div className="flex flex-col gap-1">
        <p className="text-charcoal-muted">Cannot scan it? Type this key into the app:</p>
        <p data-testid="two-step-key" className="font-medium wrap-anywhere tabular-nums">
          {setup.secret.match(/.{1,4}/g)?.join(" ")}
        </p>
        <a href={setup.uri} className="inline-flex min-h-11 items-center self-start text-forest underline underline-offset-4">
          Open the app on this phone
        </a>
      </div>
      <Field label="6-digit code" help="The app shows it after scanning." error={errorFor("code")}>
        <CodeInput {...form.register("code")} />
      </Field>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={busy}>
          Switch on
        </Button>
        <Button type="button" variant="quiet" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function RecoveryCodes({ codes, onSaved }: { codes: string[]; onSaved: () => void }) {
  const heading = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => heading.current?.focus(), []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(codes.join("\n"));
      toast.success("Codes copied.");
    } catch {
      toast.error("Copying did not work. Please write the codes down.");
    }
  };
  return (
    <div className="flex flex-col items-start gap-4">
      <h3 ref={heading} tabIndex={-1} className="font-medium outline-none">
        Save your recovery codes
      </h3>
      <p>If you lose your phone, one of these codes signs you in. Each works once. They are not shown again.</p>
      <ul className="grid w-full max-w-sm grid-cols-2 gap-x-6 gap-y-2 rounded-panel border border-line bg-white p-4 tabular-nums">
        {codes.map((code) => (
          <li key={code} data-testid="recovery-code">
            {code}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-3">
        <Button onClick={onSaved}>I have saved them</Button>
        <Button variant="secondary" onClick={copy}>
          Copy all
        </Button>
      </div>
    </div>
  );
}

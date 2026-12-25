"use client";

import type * as React from "react";
import { toast } from "sonner";
import { useErrorText } from "@/components/forms/use-action-form";
import { ConfirmDialog, ReasonDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { Result } from "@/core/result";

/**
 * A button for a decision about a record: asks first, with a reason when one is needed, then says
 * what happened. A failed decision keeps the dialog open, so a typed reason is not lost.
 */
export function DecisionButton({
  label,
  title,
  description,
  done,
  destructive,
  secondary = destructive,
  reasonLabel,
  trigger,
  action,
}: {
  label: string;
  title: string;
  description: React.ReactNode;
  /** what the owner reads once the server has done it */
  done: string;
  destructive?: boolean;
  /** not the main thing to do here */
  secondary?: boolean;
  /** asks for a reason under this label */
  reasonLabel?: string;
  /** another button to open it, for a list with one on every row */
  trigger?: React.ReactNode;
  action: (reason: string) => Promise<Result<unknown>>;
}) {
  const text = useErrorText();
  const run = async (reason: string) => {
    const result = await action(reason).catch(() => null);
    if (!result?.ok) {
      const message = text(result ? result.error : { messageKey: "errors.offline" });
      toast.error(message);
      throw new Error(message); // the dialogs stay open when this fails
    }
    toast.success(done);
  };
  const shared = {
    title,
    description,
    confirmLabel: label,
    destructive,
    trigger: trigger ?? <Button variant={secondary || destructive ? "secondary" : "primary"}>{label}</Button>,
  };
  return reasonLabel ? (
    <ReasonDialog {...shared} reasonLabel={reasonLabel} onConfirm={run} />
  ) : (
    <ConfirmDialog {...shared} onConfirm={() => run("")} />
  );
}

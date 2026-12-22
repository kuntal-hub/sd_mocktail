"use client";

import { useTranslations } from "next-intl";
import { AlertDialog as AlertDialogPrimitive } from "radix-ui";
import * as React from "react";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { Field } from "./field";
import { Textarea } from "./input";

/**
 * ConfirmDialog and ReasonDialog (DESIGN-SYSTEM §6.1). Both use the alert-dialog role: focus starts
 * on Cancel, clicking outside does not close, Escape cancels. The confirm action awaits the caller's
 * promise and stays open with a spinner until the server answers; it never reports success itself.
 */
const overlay =
  "fixed inset-0 z-50 bg-forest/45 duration-240 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0";
const content = cn(
  "fixed top-1/2 left-1/2 z-50 grid w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-5 rounded-panel bg-white p-6 text-charcoal shadow-float outline-none",
  "duration-240 ease-out data-open:animate-in data-open:fade-in-0 data-open:zoom-in-97 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-97",
);

interface BaseProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  confirmLabel?: React.ReactNode;
  /** destructive actions (void, delete, reject) show the danger button */
  destructive?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** the element that opens the dialog */
  trigger?: React.ReactNode;
}

export interface ConfirmDialogProps extends BaseProps {
  onConfirm: () => Promise<void> | void;
}

function useControlled(open: boolean | undefined, onOpenChange?: (open: boolean) => void) {
  const [inner, setInner] = React.useState(false);
  const isOpen = open ?? inner;
  const setOpen = (v: boolean) => {
    if (open === undefined) setInner(v);
    onOpenChange?.(v);
  };
  return [isOpen, setOpen] as const;
}

export function ConfirmDialog({ title, description, confirmLabel, destructive, open, onOpenChange, trigger, onConfirm }: ConfirmDialogProps) {
  const t = useTranslations("ui");
  const [isOpen, setOpen] = useControlled(open, onOpenChange);
  const [busy, setBusy] = React.useState(false);

  async function confirm(event: React.MouseEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await onConfirm();
      setOpen(false);
    } catch {
      // The caller reports the failure (toast or inline); the dialog stays open so nothing is lost.
    } finally {
      setBusy(false);
    }
  }

  return (
    <AlertDialogPrimitive.Root open={isOpen} onOpenChange={(v) => !busy && setOpen(v)}>
      {trigger ? <AlertDialogPrimitive.Trigger asChild>{trigger}</AlertDialogPrimitive.Trigger> : null}
      <AlertDialogPrimitive.Portal>
        <AlertDialogPrimitive.Overlay className={overlay} />
        <AlertDialogPrimitive.Content className={content}>
          <div className="flex flex-col gap-2">
            <AlertDialogPrimitive.Title className="font-display text-h3 text-forest">{title}</AlertDialogPrimitive.Title>
            {description ? <AlertDialogPrimitive.Description className="text-charcoal-muted">{description}</AlertDialogPrimitive.Description> : null}
          </div>
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <AlertDialogPrimitive.Cancel asChild>
              <Button variant="secondary" disabled={busy}>
                {t("cancel")}
              </Button>
            </AlertDialogPrimitive.Cancel>
            <AlertDialogPrimitive.Action asChild>
              <Button variant={destructive ? "danger" : "primary"} loading={busy} onClick={confirm}>
                {confirmLabel ?? t("confirm.defaultConfirm")}
              </Button>
            </AlertDialogPrimitive.Action>
          </div>
        </AlertDialogPrimitive.Content>
      </AlertDialogPrimitive.Portal>
    </AlertDialogPrimitive.Root>
  );
}

export interface ReasonDialogProps extends BaseProps {
  /** receives the trimmed reason; required before the action can run */
  onConfirm: (reason: string) => Promise<void> | void;
  reasonLabel?: React.ReactNode;
  maxLength?: number;
}

/** For voids, rejections, overrides and hiding low ratings: the reason is required and saved. */
export function ReasonDialog({ title, description, confirmLabel, destructive, open, onOpenChange, trigger, onConfirm, reasonLabel, maxLength = 500 }: ReasonDialogProps) {
  const t = useTranslations("ui");
  const [isOpen, setOpen] = useControlled(open, onOpenChange);
  const [busy, setBusy] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  async function confirm(event: React.MouseEvent) {
    event.preventDefault();
    const value = reason.trim();
    if (!value) {
      setError(t("reason.required"));
      return;
    }
    setBusy(true);
    try {
      await onConfirm(value);
      setOpen(false);
      setReason("");
    } catch {
      // The caller reports the failure; the typed reason is kept.
    } finally {
      setBusy(false);
    }
  }

  return (
    <AlertDialogPrimitive.Root open={isOpen} onOpenChange={(v) => !busy && setOpen(v)}>
      {trigger ? <AlertDialogPrimitive.Trigger asChild>{trigger}</AlertDialogPrimitive.Trigger> : null}
      <AlertDialogPrimitive.Portal>
        <AlertDialogPrimitive.Overlay className={overlay} />
        <AlertDialogPrimitive.Content className={content}>
          <div className="flex flex-col gap-2">
            <AlertDialogPrimitive.Title className="font-display text-h3 text-forest">{title}</AlertDialogPrimitive.Title>
            {description ? <AlertDialogPrimitive.Description className="text-charcoal-muted">{description}</AlertDialogPrimitive.Description> : null}
          </div>
          <Field label={reasonLabel ?? t("reason.label")} help={t("reason.hint")} error={error}>
            <Textarea
              value={reason}
              maxLength={maxLength}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
            />
          </Field>
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <AlertDialogPrimitive.Cancel asChild>
              <Button variant="secondary" disabled={busy}>
                {t("cancel")}
              </Button>
            </AlertDialogPrimitive.Cancel>
            <Button variant={destructive ? "danger" : "primary"} loading={busy} onClick={confirm}>
              {confirmLabel ?? t("confirm.defaultConfirm")}
            </Button>
          </div>
        </AlertDialogPrimitive.Content>
      </AlertDialogPrimitive.Portal>
    </AlertDialogPrimitive.Root>
  );
}

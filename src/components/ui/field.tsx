"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { cn } from "@/lib/utils";
import { Label } from "./label";

/**
 * One form field: visible label, the control, help text and the error (A11Y-03).
 * Wires `id`, `aria-describedby` and `aria-invalid` onto the single child control, so every input
 * is labelled and its help and error are read out. Errors say what to do; the typed value is kept.
 */
export interface FieldProps {
  label: React.ReactNode;
  help?: React.ReactNode;
  error?: React.ReactNode;
  optional?: boolean;
  className?: string;
  /** the control; receives id, aria-describedby and aria-invalid */
  children: React.ReactElement<{ id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean }>;
}

export function Field({ label, help, error, optional, className, children }: FieldProps) {
  const t = useTranslations("ui");
  const autoId = React.useId();
  const id = children.props.id ?? autoId;
  const helpId = help ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [helpId, errorId, children.props["aria-describedby"]].filter(Boolean).join(" ") || undefined;
  return (
    <div data-slot="field" className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id}>
        {label}
        {optional ? <span className="font-normal text-charcoal-muted">({t("optional")})</span> : null}
      </Label>
      {React.cloneElement(children, { id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {help ? (
        <p id={helpId} className="text-small text-charcoal-muted">
          {help}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-small font-medium text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

"use client";

import { useTranslations } from "next-intl";
import type * as React from "react";
import { normaliseIndianMobile } from "@/core/validation";
import { cn } from "@/lib/utils";
import { fieldBase } from "./input";

/**
 * Indian mobile number: fixed +91 prefix, 10 digits starting 6–9 (DESIGN-SYSTEM §6.1).
 * The field keeps exactly what the person typed (spaces allowed); `onValueChange` also gives the
 * normalised "+91XXXXXXXXXX" or null. The server validates again with `phoneIN`.
 */
export interface PhoneInputProps extends Omit<React.ComponentProps<"input">, "type" | "value" | "onChange"> {
  value: string;
  onValueChange: (raw: string, normalised: string | null) => void;
}

export function PhoneInput({ value, onValueChange, className, ...props }: PhoneInputProps) {
  const t = useTranslations("ui");
  return (
    <div className={cn("flex h-11 w-full", className)}>
      <span
        aria-hidden="true"
        className="inline-flex items-center rounded-l-crisp border border-r-0 border-line-strong bg-ivory-deep px-3 text-body text-charcoal tabular-nums"
      >
        {t("phone.countryCode")}
      </span>
      <input
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        maxLength={14}
        value={value}
        onChange={(e) => {
          const raw = e.target.value.replace(/[^\d\s]/g, "");
          onValueChange(raw, normaliseIndianMobile(raw));
        }}
        className={cn(fieldBase, "h-11 rounded-l-none tabular-nums")}
        {...props}
      />
    </div>
  );
}

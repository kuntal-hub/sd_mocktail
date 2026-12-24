"use client";

import { EyeIcon, EyeOffIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Password field with a show/hide button, so people can check what they typed on a phone. */
export function PasswordInput({ className, ...props }: Omit<React.ComponentProps<"input">, "type">) {
  const t = useTranslations("auth.fields");
  const [shown, setShown] = React.useState(false);
  const Icon = shown ? EyeOffIcon : EyeIcon;
  return (
    <div className="relative">
      <Input type={shown ? "text" : "password"} className={cn("pr-12", className)} {...props} />
      <button
        type="button"
        onClick={() => setShown((s) => !s)}
        aria-label={shown ? t("hidePassword") : t("showPassword")}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-crisp text-charcoal-muted hover:text-forest"
      >
        <Icon className="size-5" aria-hidden="true" />
      </button>
    </div>
  );
}

/** Six-digit code field: numeric keyboard, and phones can fill the code in from the message. */
export function CodeInput({ className, ...props }: Omit<React.ComponentProps<"input">, "type">) {
  return (
    <Input
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      className={cn("max-w-44 text-center text-h4 tabular-nums", className)}
      {...props}
    />
  );
}

"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { whatsappShareLink } from "@/core/share";

interface Props {
  url: string;
  label: string;
  /** the text for WhatsApp; without it there is no such button */
  message?: string;
  /** what to say once the link is copied */
  copied: string;
  children?: React.ReactNode;
}

/** A private address to copy or to send with WhatsApp. It never says "sent": nobody here can know that. */
export function CopyLink({ url, label, message, copied, children }: Props) {
  const t = useTranslations("guests.link");
  const field = React.useRef<HTMLInputElement>(null);
  const [note, setNote] = React.useState<string | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setNote(copied);
    } catch {
      field.current?.select(); // not allowed here: the person copies the marked link
      setNote(t("copyYourself", { url }));
    }
  };
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <Field label={label}>
        <Input ref={field} readOnly value={url} onFocus={(e) => e.target.select()} className="bg-ivory-deep" />
      </Field>
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" size="sm" onClick={copy}>
          {t("copy")}
        </Button>
        {message ? (
          <Button asChild variant="secondary" size="sm">
            <a href={whatsappShareLink(message)} target="_blank" rel="noreferrer">
              {t("whatsapp")}
            </a>
          </Button>
        ) : null}
        {children}
      </div>
      <p role="status" className="wrap-anywhere text-small text-charcoal-muted empty:hidden">
        {note}
      </p>
    </div>
  );
}

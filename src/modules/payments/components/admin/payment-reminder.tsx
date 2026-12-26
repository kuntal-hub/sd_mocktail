"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";

/**
 * A reminder to pay, sent by the owner in WhatsApp (§17.3). We only open WhatsApp with the text, so we
 * never say that it was sent. Copying works without WhatsApp too.
 */
export function PaymentReminder({ href, message, locale }: { href: string | null; message: string; locale: "en" | "bn" }) {
  const [note, setNote] = React.useState("");
  const text = React.useRef<HTMLTextAreaElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setNote("Message copied.");
    } catch {
      text.current?.select(); // the browser does not allow it here: the owner copies the marked text
      setNote("Your browser did not let us copy. The text is marked, copy it yourself.");
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <textarea ref={text} readOnly lang={locale} aria-label="Reminder" value={message} rows={4} className="w-full resize-none rounded-crisp border border-line bg-ivory p-3" />
      <div className="flex flex-wrap gap-3">
        {href ? (
          <Button asChild>
            <a href={href} target="_blank" rel="noreferrer" onClick={() => setNote("Opened in WhatsApp. Press send there.")}>
              Open in WhatsApp
            </a>
          </Button>
        ) : null}
        <Button variant="secondary" onClick={copy}>
          Copy message
        </Button>
      </div>
      <p role="status" className="text-small text-charcoal-muted empty:hidden">
        {note}
      </p>
    </div>
  );
}

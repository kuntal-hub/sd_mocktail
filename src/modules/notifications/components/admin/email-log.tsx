"use client";

import * as React from "react";
import { toast } from "sonner";
import { useErrorText } from "@/components/forms/use-action-form";
import { StatusPill, type StatusTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { formatDateTime } from "@/core/dates";
import { resendEmailAction } from "../../actions";
import type { EmailLogItem } from "../../queries";

/** "Sent" only means the mail server accepted it; nothing here claims delivery (§0.4). */
const STATUS: Record<EmailLogItem["status"], { tone: StatusTone; label: string }> = {
  queued: { tone: "pending", label: "Waiting" },
  sent: { tone: "success", label: "Sent" },
  logged: { tone: "neutral", label: "Not sent, only logged" },
  failed: { tone: "danger", label: "Failed" },
};

export function EmailLogTable({ items }: { items: EmailLogItem[] }) {
  return (
    <ResponsiveTable
      caption="Emails, newest first"
      rows={items}
      rowKey={(r) => r.id}
      columns={[
        { key: "subject", header: "Subject", primary: true, cell: (r) => <span className="wrap-anywhere">{r.subject}</span> },
        { key: "to", header: "To", cell: (r) => <span className="wrap-anywhere">{r.to}</span> },
        { key: "at", header: "Time", cell: (r) => formatDateTime(r.at, "en") },
        {
          key: "status",
          header: "Status",
          cell: (r) => (
            <span className="inline-flex flex-col items-end gap-1 md:items-start">
              <StatusPill tone={STATUS[r.status].tone}>{STATUS[r.status].label}</StatusPill>
              {r.error ? <span className="text-small wrap-anywhere text-danger">{r.error}</span> : null}
            </span>
          ),
        },
        { key: "action", header: "Action", cell: (r) => (r.canResend ? <Resend item={r} /> : "Cannot be resent") },
      ]}
    />
  );
}

function Resend({ item }: { item: EmailLogItem }) {
  const text = useErrorText();
  const [busy, start] = React.useTransition();
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={busy}
      aria-label={`Send again: ${item.subject}`}
      onClick={() =>
        start(async () => {
          const result = await resendEmailAction(item.id).catch(() => null);
          if (!result?.ok) toast.error(text(result ? result.error : { messageKey: "errors.offline" }));
          else if (result.data === "sent") toast.success("Email sent again.");
          else if (result.data === "logged") toast.warning("No mail account is set up, so nothing was sent.");
          else toast.error("The email could not be sent. The reason is in the list.");
        })
      }
    >
      Send again
    </Button>
  );
}

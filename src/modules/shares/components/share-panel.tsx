"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { FormMessage } from "@/components/forms/form-message";
import { useErrorText } from "@/components/forms/use-action-form";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/toggle-group";
import { formatDate, formatDateTime } from "@/core/dates";
import type { Result } from "@/core/result";
import { SHARE_DAYS, type ShareDays, whatsappShareLink } from "@/core/share";
import { revokeShareAction } from "../actions";
import type { ShareLinkItem } from "../queries";

/**
 * Making, sending and stopping private links, for anything that can be shared. `create` is the
 * action of the thing being shared, which checks who it belongs to; `message` is the text for WhatsApp.
 */
export function SharePanel({
  links,
  create,
  message,
}: {
  links: ShareLinkItem[];
  create: (days: ShareDays) => Promise<Result<{ url: string }>>;
  message: (url: string) => string;
}) {
  const t = useTranslations("share");
  const text = useErrorText();
  const [days, setDays] = React.useState<ShareDays>(30);
  const [url, setUrl] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [note, setNote] = React.useState<string | null>(null);
  const field = React.useRef<HTMLInputElement>(null);

  async function make() {
    setBusy(true);
    setError(null);
    setNote(null);
    const result = await create(days).catch(() => null);
    setBusy(false);
    if (result?.ok) setUrl(result.data.url);
    else setError(text(result ? result.error : { messageKey: "errors.offline" }));
  }

  async function copy(value: string, done: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNote(done);
    } catch {
      field.current?.select(); // the browser does not allow it here: the person copies the marked link
      setNote(t("copyYourself"));
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col items-start gap-3">
        <p id="share-days" className="font-medium">
          {t("daysLabel")}
        </p>
        <SegmentedControl aria-label={t("daysLabel")} value={String(days)} onValueChange={(v) => setDays(Number(v) as ShareDays)}>
          {SHARE_DAYS.map((n) => (
            <SegmentedControlItem key={n} value={String(n)}>
              {t("days", { count: n })}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
        <Button onClick={make} loading={busy} variant={url ? "secondary" : "primary"}>
          {url ? t("another") : t("create")}
        </Button>
      </div>
      <FormMessage>{error}</FormMessage>
      {url ? (
        <div className="flex flex-col gap-4 rounded-panel border border-line bg-white p-4">
          <Field label={t("link")} help={t("once")}>
            <Input ref={field} readOnly value={url} onFocus={(e) => e.target.select()} className="bg-ivory-deep" />
          </Field>
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" size="sm" onClick={() => copy(url, t("linkCopied"))}>
              {t("copyLink")}
            </Button>
            <Button asChild variant="secondary" size="sm">
              <a href={whatsappShareLink(message(url))} target="_blank" rel="noreferrer" onClick={() => setNote(t("inWhatsapp"))}>
                {t("whatsapp")}
              </a>
            </Button>
            <Button variant="quiet" size="sm" onClick={() => copy(message(url), t("messageCopied"))}>
              {t("copyMessage")}
            </Button>
          </div>
          <p role="status" className="text-small text-charcoal-muted empty:hidden">
            {note}
          </p>
        </div>
      ) : null}
      {links.length > 0 ? <LinkList links={links} onStopped={() => setUrl(null)} /> : null}
    </div>
  );
}

function LinkList({ links, onStopped }: { links: ShareLinkItem[]; onStopped: () => void }) {
  const t = useTranslations("share");
  const locale = useLocale() as "en" | "bn";
  const text = useErrorText();
  const [error, setError] = React.useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-medium">{t("list")}</h3>
      <FormMessage>{error}</FormMessage>
      <ul className="divide-y divide-line rounded-panel border border-line bg-white">
        {links.map((link) => {
          const made = formatDateTime(new Date(link.createdAt), locale);
          return (
            <li key={link.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
              <div className="min-w-0">
                <p>{t("made", { date: made })}</p>
                <p className="text-small text-charcoal-muted">
                  {link.state === "active"
                    ? t("until", { date: formatDate(new Date(link.expiresAt), locale) })
                    : t(`state.${link.state}`)}
                  {" "}
                  {link.lastOpenedAt
                    ? t("opened", { count: link.openCount, date: formatDateTime(new Date(link.lastOpenedAt), locale) })
                    : t("notOpened")}
                </p>
              </div>
              {link.state === "active" ? (
                <ConfirmDialog
                  title={t("stopTitle")}
                  description={t("stopBody")}
                  confirmLabel={t("stop")}
                  destructive
                  trigger={
                    <Button variant="quiet" size="sm" className="-mr-3" aria-label={t("stopNamed", { date: made })}>
                      {t("stop")}
                    </Button>
                  }
                  onConfirm={async () => {
                    const result = await revokeShareAction(link.id).catch(() => null);
                    if (result?.ok) onStopped();
                    setError(result?.ok ? null : text(result ? result.error : { messageKey: "errors.offline" }));
                  }}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

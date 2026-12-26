"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { FormMessage } from "@/components/forms/form-message";
import { useErrorText } from "@/components/forms/use-action-form";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Link } from "@/lib/i18n/navigation";
import type { QrPicture } from "@/lib/qr";
import { useListAction } from "@/modules/menus/components/saved-menus";
import { invitationLinkAction, stopInvitationLinkAction } from "../actions";
import { CopyLink } from "./copy-link";

/** One address for everybody who holds the invitation, with its QR code. */
export function InvitationLink({ eventId, canMakeCard, link }: { eventId: string; canMakeCard: boolean; link: { url: string; qr: QrPicture } | null }) {
  const t = useTranslations("guests.invitation");
  const text = useErrorText();
  const run = useListAction();
  const [error, setError] = React.useState<string | null>(null);
  const [busy, start] = React.useTransition();
  const make = () =>
    start(async () => {
      const result = await invitationLinkAction(eventId, false).catch(() => null);
      setError(result?.ok ? null : text(result ? result.error : { messageKey: "errors.offline" }));
    });
  return (
    <section className="flex flex-col gap-4 border-t border-line pt-6">
      <div className="flex max-w-measure flex-col gap-1">
        <h2 className="font-display text-h4 text-forest">{t("title")}</h2>
        <p className="text-charcoal-muted">{t("body")}</p>
      </div>
      <FormMessage>{error}</FormMessage>
      {link ? (
        <div className="flex max-w-2xl flex-col gap-5 sm:flex-row sm:items-start">
          <svg
            viewBox={`-2 -2 ${link.qr.size + 4} ${link.qr.size + 4}`}
            role="img"
            aria-label={t("title")}
            className="size-36 shrink-0 rounded-crisp border border-line bg-white text-charcoal"
            shapeRendering="crispEdges"
          >
            <path d={link.qr.path} fill="currentColor" />
          </svg>
          <div className="min-w-0 flex-1">
            <CopyLink url={link.url} label={t("title")} copied={t("copied")}>
              {canMakeCard ? (
                <Button asChild variant="secondary" size="sm">
                  <Link href={`/account/designs/invitations/new?event=${eventId}`}>{t("card")}</Link>
                </Button>
              ) : null}
              <ConfirmDialog
                title={t("stopTitle")}
                description={t("stopBody")}
                confirmLabel={t("stop")}
                destructive
                trigger={
                  <Button variant="quiet" size="sm" className="text-danger">
                    {t("stop")}
                  </Button>
                }
                onConfirm={() => run(stopInvitationLinkAction(eventId), t("stopped"))}
              />
            </CopyLink>
          </div>
        </div>
      ) : (
        <Button variant="secondary" loading={busy} onClick={make} className="self-start">
          {t("make")}
        </Button>
      )}
    </section>
  );
}

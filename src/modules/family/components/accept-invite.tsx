"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { FormMessage } from "@/components/forms/form-message";
import { useErrorText } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/lib/i18n/navigation";
import { acceptInviteAction } from "../actions";

/** Joins an event, from the link of an invitation or from the list of invitations in the account. */
export function AcceptInvite({ invite, name }: { invite: { token: string } | { id: string }; name?: string }) {
  const t = useTranslations("family.inviteCard");
  const text = useErrorText();
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const [busy, start] = React.useTransition();
  const join = () =>
    start(async () => {
      setError(null);
      const result = await acceptInviteAction(invite).catch(() => null);
      if (result?.ok) router.push(`/account/events/${result.data.eventId}`);
      else setError(text(result ? result.error : { messageKey: "errors.offline" }));
    });
  return (
    <div className="flex flex-col items-start gap-3">
      <Button loading={busy} onClick={join} aria-label={name ? `${t("accept")}: ${name}` : undefined}>
        {t("accept")}
      </Button>
      <FormMessage>{error}</FormMessage>
    </div>
  );
}

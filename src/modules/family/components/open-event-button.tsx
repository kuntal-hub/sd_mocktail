"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { FormMessage } from "@/components/forms/form-message";
import { useErrorText } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/lib/i18n/navigation";
import { openBookingEventAction } from "../actions";

/** From a booking to its guests and family. A booking made by phone gets its plan here the first time. */
export function OpenEventButton({ bookingId }: { bookingId: string }) {
  const t = useTranslations("family.lists");
  const text = useErrorText();
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const [busy, start] = React.useTransition();
  return (
    <div className="flex flex-col items-start gap-3">
      <Button
        variant="secondary"
        loading={busy}
        onClick={() =>
          start(async () => {
            setError(null);
            const result = await openBookingEventAction(bookingId).catch(() => null);
            if (result?.ok) router.push(`/account/events/${result.data.eventId}`);
            else setError(text(result ? result.error : { messageKey: "errors.offline" }));
          })
        }
      >
        {t("open")}
      </Button>
      <FormMessage>{error}</FormMessage>
    </div>
  );
}

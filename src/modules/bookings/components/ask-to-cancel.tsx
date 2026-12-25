"use client";

import { useTranslations } from "next-intl";
import { DecisionButton } from "@/components/admin/decision-button";
import { askToCancelAction } from "../actions";

/** A request, not a cancellation: the owner answers with the charge (D-038). */
export function AskToCancel({ bookingId }: { bookingId: string }) {
  const t = useTranslations("booking.cancel");
  return (
    <DecisionButton
      label={t("ask")}
      title={t("askTitle")}
      description={t("askBody")}
      reasonLabel={t("reason")}
      done={t("done")}
      secondary
      action={(reason) => askToCancelAction({ bookingId, reason })}
    />
  );
}

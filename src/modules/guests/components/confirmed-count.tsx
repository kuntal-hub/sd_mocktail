"use client";

import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useErrorText } from "@/components/forms/use-action-form";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { countStep, type EventStage } from "@/core/guests";
import { confirmedCountAction } from "../actions";

const EXPLAIN = { update_draft: "draft", tell_owner: "asked", ask_change: "agreed", too_late: "late" } as const;

interface Props {
  eventId: string;
  stage: EventStage;
  confirmed: number;
  booked: number;
  waiting: number;
  isHost: boolean;
}

/** The number that said yes beside the number the food is planned for. An agreed price never changes from here. */
export function ConfirmedCount({ eventId, stage, confirmed, booked, waiting, isHost }: Props) {
  const t = useTranslations("guests.count");
  const text = useErrorText();
  if (stage === "over" || stage === "cancelled") return null;
  const step = countStep(stage, confirmed, booked);
  const explain = step === "same" ? t("same") : t(EXPLAIN[step]);
  const update = async () => {
    const result = await confirmedCountAction(eventId, confirmed).catch(() => null);
    if (result?.ok) return void toast.success(t(`done.${result.data}`, { count: confirmed }));
    toast.error(text(result ? result.error : { messageKey: "errors.offline" }));
    throw new Error("not saved"); // keeps the question open
  };
  return (
    <section className="flex flex-col items-start gap-3 rounded-panel bg-ivory-deep p-5">
      <h2 className="font-display text-h4 text-forest">{booked > 0 ? t("title", { booked, confirmed }) : t("titleNone", { confirmed })}</h2>
      {waiting > 0 ? <p>{t("waiting", { count: waiting })}</p> : null}
      <p>{explain}</p>
      {step === "same" || step === "too_late" ? null : isHost ? (
        <ConfirmDialog
          title={t("confirmTitle", { count: confirmed })}
          description={explain}
          confirmLabel={t("update", { count: confirmed })}
          trigger={<Button>{t("update", { count: confirmed })}</Button>}
          onConfirm={update}
        />
      ) : (
        <p className="text-charcoal-muted">{t("hostOnly")}</p>
      )}
    </section>
  );
}

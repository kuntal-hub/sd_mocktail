"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { useErrorText } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import type { ResultError } from "@/core/result";
import { Link, useRouter } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import type { DraftKind } from "@/modules/menus/draft";
import { useBuilder } from "@/modules/menus/components/builder/builder-context";
import { PlanCard } from "@/modules/menus/components/builder/plan-parts";
import { SignInToSave } from "@/modules/menus/components/builder/save-control";
import { sendPlanAction } from "../actions";
import type { EventKind } from "../constants";
import { type Missing, missingToSend } from "../ready";

/** How the customer is reached, from their account. */
export interface Contact {
  name: string;
  phone: string;
  email: string;
}
const KIND: Record<Exclude<DraftKind, "menu">, EventKind> = { event: "wizard", service: "single_service", catering: "catering", package: "package" };

/** The last card of a catering, package or service plan. */
export function SendCard({ contact }: { contact: Contact | null }) {
  const t = useTranslations("event.send");
  const { setup } = useBuilder();
  if (setup.viewer === "other") return null;
  return (
    <PlanCard id="send" title={t("cardTitle")} help={t("help")}>
      <SendPlan contact={contact} />
    </PlanCard>
  );
}

/**
 * Asks for a quotation (BME-06): the last changes are saved first, then exactly that version is sent.
 * Nothing is said to be sent before the server has given a number.
 */
export function SendPlan({ contact, onMissing }: { contact: Contact | null; onMissing?: (what: Missing) => void }) {
  const t = useTranslations("event.send");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const errorText = useErrorText();
  const { setup, state, draft, result, flush, close, save } = useBuilder();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<Pick<ResultError, "messageKey" | "values"> | null>(null);
  const missing = missingToSend(KIND[setup.kind as Exclude<DraftKind, "menu">], draft, result.issues, setup.today);

  if (setup.viewer === "other") return null;
  if (missing.length > 0) {
    return (
      <div className="flex flex-col gap-2" data-testid="missing-to-send">
        <p className="font-medium">{t("missingTitle")}</p>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          {missing.map((what) => (
            <li key={what}>
              {onMissing ? (
                <button type="button" onClick={() => onMissing(what)} className="min-h-11 text-left text-forest underline underline-offset-4">
                  {t(`missing.${what}`)}
                </button>
              ) : (
                t(`missing.${what}`)
              )}
            </li>
          ))}
        </ul>
      </div>
    );
  }
  if (setup.viewer === "guest" || state.status === "signedOut") {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="max-w-measure">{t("signInFirst")}</p>
        <SignInToSave>
          <Button size="lg">{t("signIn")}</Button>
        </SignInToSave>
      </div>
    );
  }

  const send = async () => {
    setBusy(true);
    setError(null);
    const saved = await flush();
    // Not saved: the notices at the top of the page say why, and what can be done.
    if (!saved) {
      setBusy(false);
      setError({ messageKey: "event.send.errors.notSaved" });
      return;
    }
    const answer = await sendPlanAction({ ...saved, shown: { status: result.status, totalPaise: result.totalPaise }, locale }).catch(() => null);
    if (answer?.ok) {
      close();
      router.push(`/build/submitted/${answer.data.number}`);
      return; // stays busy until the next page is there, so nobody sends twice
    }
    setBusy(false);
    setError(answer ? answer.error : { messageKey: "errors.offline" });
    if (answer?.error.code === "PRICE_CHANGED") save(); // brings the new prices to the screen
  };
  return (
    <div className="flex flex-col items-start gap-4">
      {contact ? (
        <p className="max-w-measure">
          {t("reach", { name: contact.name, phone: contact.phone || contact.email })}{" "}
          <Link href="/account/profile" prefetch={false} className="text-forest underline underline-offset-4">
            {t("changeContact")}
          </Link>
        </p>
      ) : null}
      <p className="max-w-measure text-charcoal-muted">{t("noObligation")}</p>
      <Button size="lg" loading={busy} onClick={send}>
        {t("button")}
      </Button>
      {error ? (
        <p role="alert" className="max-w-measure font-medium text-danger">
          {errorText(error)}
        </p>
      ) : null}
    </div>
  );
}

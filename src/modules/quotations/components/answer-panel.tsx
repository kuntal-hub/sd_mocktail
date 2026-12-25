"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { FormMessage } from "@/components/forms/form-message";
import { useErrorText } from "@/components/forms/use-action-form";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { answerQuotationAction } from "../actions";
import type { QuotationAnswer } from "../schema";

/** The field appears because the person asked for it, so writing can begin at once. */
const focusNow = (field: HTMLTextAreaElement | null) => field?.focus();

/** Accept, ask for changes, or say no (WF-03). After the last day only a new quotation can be asked for. */
export function AnswerPanel({
  revisionId,
  number,
  expired,
  isChange,
  total,
  advance,
  until,
}: {
  revisionId: string;
  number: string;
  expired: boolean;
  isChange: boolean;
  total: string;
  advance: string;
  until: string;
}) {
  const t = useTranslations("quotation.answer");
  const ui = useTranslations("ui");
  const text = useErrorText();
  const [mode, setMode] = React.useState<"change" | "reject" | null>(null);
  const [words, setWords] = React.useState("");
  const [close, setClose] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [missing, setMissing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // When it works the page is read again, and this panel goes away or shows the new state.
  const send = async (answer: QuotationAnswer) => {
    setBusy(true);
    setError(null);
    const result = await answerQuotationAction(answer).catch(() => null);
    setBusy(false);
    if (!result?.ok) setError(text(result ? result.error : { messageKey: "errors.offline" }));
    return result?.ok ?? false;
  };
  const sendWords = () => {
    if (!words.trim()) {
      setMissing(true);
      return;
    }
    void send(mode === "change" ? { revisionId, action: "request_changes", text: words } : { revisionId, action: "reject", text: words, close });
  };

  if (expired) {
    return (
      <section className="surface-forest flex flex-col gap-4 rounded-panel p-5">
        <h2 className="font-display text-h4">{t("expiredTitle")}</h2>
        <p>{t("expiredBody", { date: until })}</p>
        <FormMessage>{error}</FormMessage>
        <Button loading={busy} onClick={() => void send({ revisionId, action: "renew", text: "" })}>
          {t("renew")}
        </Button>
      </section>
    );
  }
  return (
    <section className="flex flex-col gap-4 rounded-panel border-2 border-forest bg-white p-5" aria-labelledby="answer-title">
      <div>
        <h2 id="answer-title" className="font-display text-h4 text-forest">
          {t("title")}
        </h2>
        <p>{t("until", { date: until })}</p>
      </div>
      <FormMessage>{error}</FormMessage>
      {mode === null ? (
        <div className="flex flex-col gap-3">
          <ConfirmDialog
            title={t("acceptTitle", { number })}
            description={isChange ? t("acceptChangeBody", { total }) : t("acceptBody", { total, advance })}
            confirmLabel={t("accept")}
            onConfirm={async () => {
              await send({ revisionId, action: "accept" });
            }}
            trigger={<Button size="lg">{t("accept")}</Button>}
          />
          <Button variant="secondary" onClick={() => setMode("change")}>
            {t("change")}
          </Button>
          <Button variant="quiet" onClick={() => setMode("reject")}>
            {t("reject")}
          </Button>
        </div>
      ) : (
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            sendWords();
          }}
        >
          <div>
            <h3 className="font-medium">{mode === "change" ? t("changeTitle") : t("rejectTitle")}</h3>
            <p className="text-charcoal-muted">{mode === "change" ? t("changeBody") : t("rejectBody")}</p>
          </div>
          <Field label={mode === "change" ? t("changeLabel") : t("rejectLabel")} error={missing ? text({ messageKey: "validation.required" }) : undefined}>
            <Textarea
              rows={4}
              maxLength={1000}
              ref={focusNow}
              value={words}
              onChange={(e) => {
                setWords(e.target.value);
                setMissing(false);
              }}
            />
          </Field>
          {mode === "reject" && !isChange ? (
            <div className="flex min-h-11 items-start gap-3">
              <Checkbox id="close-booking" className="mt-1" checked={close} onCheckedChange={(on) => setClose(on === true)} />
              <label htmlFor="close-booking">{t("rejectClose")}</label>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={busy} variant={mode === "reject" ? "danger" : "primary"}>
              {mode === "change" ? t("change") : t("rejectSend")}
            </Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => setMode(null)}>
              {ui("cancel")}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}

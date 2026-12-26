"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { AlponaDivider } from "@/components/brand/alpona";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { formatDate, formatTime, type LocalDate } from "@/core/dates";
import { useRouter } from "@/lib/i18n/navigation";
import { answerInvitationAction } from "../actions";
import type { ReplyPage } from "../queries";
import { replyForm, type ReplyFormValues } from "../schema";
import { ReplyFields } from "./reply-fields";

/** What a guest sees behind a private link: the event in short, and one question (§14.6). */
export function GuestReplyPage({ token, page }: { token: string; page: ReplyPage }) {
  const t = useTranslations("guests.page");
  const locale = useLocale() as "en" | "bn";
  const [changing, setChanging] = React.useState(false);
  const reply = page.guest?.reply ?? null;
  const type = page.eventType && (page.eventType[locale] || page.eventType.en);
  const time = page.startTime ? formatTime(page.startTime, locale) : null;
  return (
    <article className="mx-auto flex w-full max-w-lg flex-col gap-8 rounded-panel border border-line bg-ivory px-5 py-8 shadow-float sm:px-10">
      <header className="flex flex-col items-center gap-2 text-center">
        <p>{t("invited")}</p>
        <h2 className="font-display text-h2 wrap-anywhere text-forest">{page.eventName || type || t("event")}</h2>
        {page.eventName && type ? <p>{type}</p> : null}
        <p>{page.eventDate ? [formatDate(page.eventDate as LocalDate, locale, "full"), time].filter(Boolean).join(", ") : t("dateOpen")}</p>
        {page.place ? <p className="wrap-anywhere">{page.place}</p> : null}
        <AlponaDivider className="mt-2 max-w-64 text-gold-ink" />
      </header>
      {page.state !== "open" ? (
        <p className="text-center">{t(page.state)}</p>
      ) : reply && !changing ? (
        <section className="flex flex-col items-center gap-3 text-center">
          <p role="status" className="font-display text-h4 text-forest">
            {reply.attending ? t("thanksYes") : t("thanksNo")}
          </p>
          <p>{reply.attending ? t("comingWith", { count: reply.count }) : t("notComing")}</p>
          {reply.message ? <p className="wrap-anywhere whitespace-pre-line text-charcoal-muted">{reply.message}</p> : null}
          <Button variant="secondary" onClick={() => setChanging(true)}>
            {t("change")}
          </Button>
          <p className="text-small text-charcoal-muted">{t("ownLink")}</p>
        </section>
      ) : (
        <Answer token={token} guest={page.guest} onDone={() => setChanging(false)} />
      )}
    </article>
  );
}

function Answer({ token, guest, onDone }: { token: string; guest: ReplyPage["guest"]; onDone: () => void }) {
  const t = useTranslations("guests.page");
  const v = useTranslations("validation");
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [nameless, setNameless] = React.useState(false);
  const before = guest?.reply;
  const { form, submit, errorFor, formError, busy } = useActionForm({
    schema: replyForm,
    defaultValues: {
      attending: (before ? (before.attending ? "yes" : "no") : "") as ReplyFormValues["attending"],
      count: String(before?.count || ""),
      food: before?.food ?? "any",
      message: before?.message ?? "",
    },
    action: (values) => answerInvitationAction(token, guest ? null : name, values),
    onSuccess: ({ token: own }) => {
      // Through an invitation the guest now has an address of their own, which keeps their answer.
      if (own) router.replace(`/r/${own}`);
      else router.refresh();
      onDone();
    },
  });
  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        const missing = !guest && !name.trim();
        setNameless(missing);
        if (missing) event.preventDefault();
        else void submit(event);
      }}
    >
      {guest ? (
        <p className="font-display text-h4 wrap-anywhere text-forest">{t("dear", { name: guest.name })}</p>
      ) : (
        <Field label={t("yourName")} error={nameless ? v("required") : undefined}>
          <Input value={name} maxLength={120} autoComplete="name" onChange={(e) => setName(e.target.value)} />
        </Field>
      )}
      <ReplyFields form={form} errorFor={errorFor} labels={{ attending: t("question"), yes: t("yes"), no: t("no"), count: t("count"), food: t("food"), message: t("message") }} />
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" size="lg" loading={busy}>
        {t("send")}
      </Button>
    </form>
  );
}

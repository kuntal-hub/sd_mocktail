"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { toast } from "sonner";
import { ChoiceSelect } from "@/components/forms/choice-select";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm, useErrorText } from "@/components/forms/use-action-form";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { StatusPill, type StatusTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { formatDateTime } from "@/core/dates";
import type { Text2 } from "@/modules/catalog/dto";
import { useListAction } from "@/modules/menus/components/saved-menus";
import { addCommentAction, answerSuggestionAction, removeCommentAction, suggestDishAction } from "../actions";
import type { SuggestionStatus } from "../constants";
import type { RemarkRow } from "../queries";
import { commentForm, suggestionForm } from "../schema";

const TONES: Record<SuggestionStatus, StatusTone> = { pending: "pending", accepted: "success", declined: "neutral" };

interface ListProps {
  eventId: string;
  remarks: RemarkRow[];
  /** may accept and decline suggestions */
  canAnswer: boolean;
  /** the host may take away any remark, everyone else only their own */
  isHost: boolean;
}

/** Comments and suggested dishes, newest first. */
export function RemarkList({ eventId, remarks, canAnswer, isHost }: ListProps) {
  const t = useTranslations("family");
  const locale = useLocale() as "en" | "bn";
  const run = useListAction();
  if (remarks.length === 0) return <p className="text-charcoal-muted">{t("comments.none")}</p>;
  return (
    <ul className="divide-y divide-line border-y border-line">
      {remarks.map((r) => (
        <li key={r.id} className="flex flex-col items-start gap-2 py-4">
          <p className="text-small text-charcoal-muted">{`${r.author}, ${formatDateTime(new Date(r.at), locale)}`}</p>
          {r.dish ? <p className="font-medium wrap-anywhere text-forest">{t("suggestions.wants", { name: r.author, dish: r.dish[locale] || r.dish.en })}</p> : null}
          {r.body ? <p className="wrap-anywhere whitespace-pre-line">{r.body}</p> : null}
          {r.status ? <StatusPill tone={TONES[r.status]}>{t(`suggestions.status.${r.status}`)}</StatusPill> : null}
          <div className="flex flex-wrap gap-2 empty:hidden">
            {canAnswer && r.status === "pending" ? <AnswerSuggestion eventId={eventId} id={r.id} /> : null}
            {r.mine || isHost ? (
              <ConfirmDialog
                title={t("comments.remove")}
                confirmLabel={t("comments.remove")}
                destructive
                trigger={
                  <Button variant="quiet" size="sm" className="-ml-2.5 px-2.5 text-danger">
                    {t("comments.remove")}
                  </Button>
                }
                onConfirm={() => run(removeCommentAction({ eventId, id: r.id }), t("comments.removed"))}
              />
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

function AnswerSuggestion({ eventId, id }: { eventId: string; id: string }) {
  const t = useTranslations("family.suggestions");
  const text = useErrorText();
  const [busy, start] = React.useTransition();
  const answer = (accept: boolean) =>
    start(async () => {
      const result = await answerSuggestionAction({ eventId, id, accept }).catch(() => null);
      if (!result?.ok) return void toast.error(text(result ? result.error : { messageKey: "errors.offline" }));
      toast.success(accept ? t(result.data.onMenu ? "onMenu" : "notOnMenu") : t("status.declined"));
    });
  return (
    <>
      <Button size="sm" loading={busy} onClick={() => answer(true)}>
        {t("accept")}
      </Button>
      <Button size="sm" variant="secondary" disabled={busy} onClick={() => answer(false)}>
        {t("decline")}
      </Button>
    </>
  );
}

export function CommentForm({ eventId }: { eventId: string }) {
  const t = useTranslations("family.comments");
  const { form, submit, errorFor, formError, busy } = useActionForm({
    schema: commentForm,
    defaultValues: { eventId, body: "" },
    action: addCommentAction,
    onSuccess: () => form.reset(),
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <Field label={t("label")} error={errorFor("body")}>
        <Textarea rows={3} maxLength={1000} {...form.register("body")} />
      </Field>
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" variant="secondary" loading={busy} className="self-start">
        {t("send")}
      </Button>
    </form>
  );
}

export function SuggestDishForm({ eventId, dishes }: { eventId: string; dishes: { id: string; name: Text2 }[] }) {
  const t = useTranslations("family.suggestions");
  const locale = useLocale() as "en" | "bn";
  const { form, submit, errorFor, formError, busy } = useActionForm({
    schema: suggestionForm,
    defaultValues: { eventId, menuItemId: "", body: "" },
    action: suggestDishAction,
    onSuccess: () => form.reset(),
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field label={t("dish")} error={errorFor("menuItemId")}>
        <ChoiceSelect
          value={form.watch("menuItemId")}
          onValueChange={(v) => form.setValue("menuItemId", v, { shouldValidate: form.formState.isSubmitted })}
          placeholder={t("choose")}
          options={dishes.map((d) => ({ value: d.id, label: d.name[locale] || d.name.en }))}
        />
      </Field>
      <Field label={t("why")} optional error={errorFor("body")}>
        <Input maxLength={300} {...form.register("body")} />
      </Field>
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" variant="secondary" loading={busy} className="self-start">
        {t("send")}
      </Button>
    </form>
  );
}

"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { ChoiceSelect } from "@/components/forms/choice-select";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/core/dates";
import { useListAction } from "@/modules/menus/components/saved-menus";
import { assignTaskAction, removeTaskAction, saveTaskAction, setTaskDoneAction } from "../actions";
import type { TaskRow } from "../queries";
import { taskForm } from "../schema";

type People = { id: string; name: string }[];

const keyOf = (task: TaskRow) => ("id" in task.ref ? task.ref.id : task.ref.step);

/** What is still to be done, the nearest day first, and below it what is finished. */
export function TaskList({ eventId, tasks, people, canEdit }: { eventId: string; tasks: TaskRow[]; people: People; canEdit: boolean }) {
  const t = useTranslations("family.timeline");
  const parts = [
    { title: t("open"), empty: t("allDone"), rows: tasks.filter((x) => !x.done) },
    { title: t("finished"), empty: null, rows: tasks.filter((x) => x.done) },
  ];
  return (
    <div className="flex flex-col gap-8">
      {parts.map(({ title, empty, rows }) =>
        rows.length > 0 || empty ? (
          <section key={title}>
            <h3 className="font-display text-h4 text-forest">{title}</h3>
            {rows.length > 0 ? (
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {rows.map((task) => (
                  <TaskItem key={keyOf(task)} eventId={eventId} task={task} people={people} canEdit={canEdit} />
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-charcoal-muted">{empty}</p>
            )}
          </section>
        ) : null,
      )}
    </div>
  );
}

function TaskItem({ eventId, task, people, canEdit }: { eventId: string; task: TaskRow; people: People; canEdit: boolean }) {
  const t = useTranslations("family.timeline");
  const all = useTranslations("family.overview");
  const locale = useLocale() === "bn" ? "bn" : "en";
  const run = useListAction();
  const id = React.useId();
  const [busy, start] = React.useTransition();
  const title = task.title[locale] || task.title.en;
  const ref = { eventId, task: task.ref };
  const own = "id" in task.ref ? task.ref.id : null;
  const save = (action: () => ReturnType<typeof setTaskDoneAction>) => start(async () => void (await run(action(), all("saved")).catch(() => undefined)));
  const day = task.due ? formatDate(task.due, locale) : null;
  const facts = [
    task.done ? (task.doneBy ? t("doneBy", { name: task.doneBy }) : "") : day ? t("by", { date: day }) : "",
    task.mine ? t("yours") : task.assignee && !canEdit ? t("does", { name: task.assignee.name }) : "",
    task.auto && !task.done ? t("auto") : "",
  ].filter(Boolean);
  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div className="flex min-w-0 items-start gap-3">
        {task.auto ? null : (
          <Checkbox id={id} className="mt-0.5" checked={task.done} disabled={busy || !task.mayTick} onCheckedChange={(done) => save(() => setTaskDoneAction(ref, done === true))} />
        )}
        <div className="flex min-w-0 flex-col items-start gap-1">
          {task.auto ? (
            <p className="font-medium wrap-anywhere text-forest">{title}</p>
          ) : (
            <label htmlFor={id} className="font-medium wrap-anywhere text-forest">
              {title}
            </label>
          )}
          {facts.length > 0 ? <p className="text-small wrap-anywhere text-charcoal-muted">{facts.join(" · ")}</p> : null}
          {task.done && task.auto ? <StatusPill tone="success">{t("done")}</StatusPill> : !task.done && task.now ? <StatusPill tone="pending">{t("now")}</StatusPill> : null}
        </div>
      </div>
      {canEdit && !task.done ? (
        <div className="flex flex-wrap items-center gap-1">
          {people.length > 0 && !task.auto ? (
            <Field label={<span className="sr-only">{t("assignNamed", { task: title })}</span>} className="w-48">
              <ChoiceSelect value={task.assignee?.id ?? ""} onValueChange={(who) => save(() => assignTaskAction(ref, who))} options={assignees(people, t("nobody"))} />
            </Field>
          ) : null}
          {own ? (
            <>
              <TaskDialog eventId={eventId} people={people} task={{ id: own, title, due: task.due ?? "", assignee: task.assignee?.id ?? "" }} />
              <ConfirmDialog
                title={t("removeTitle", { task: title })}
                description={t("removeBody")}
                confirmLabel={t("remove")}
                destructive
                trigger={
                  <Button variant="quiet" size="sm" className="px-2.5 text-danger" aria-label={`${t("remove")}: ${title}`}>
                    {t("remove")}
                  </Button>
                }
                onConfirm={() => run(removeTaskAction(eventId, own), all("saved"))}
              />
            </>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

const assignees = (people: People, nobody: string) => [{ value: "", label: nobody }, ...people.map((p) => ({ value: p.id, label: p.name }))];

/** Adds a task, or changes one of their own. */
export function TaskDialog({ eventId, people, task }: { eventId: string; people: People; task?: { id: string; title: string; due: string; assignee: string } }) {
  const t = useTranslations("family.timeline");
  const [open, setOpen] = React.useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {task ? (
          <Button variant="quiet" size="sm" className="px-2.5" aria-label={`${t("edit")}: ${task.title}`}>
            {t("edit")}
          </Button>
        ) : (
          <Button>{t("add")}</Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{task ? t("editTitle") : t("add")}</DialogTitle>
          <DialogDescription className="sr-only">{t("what")}</DialogDescription>
        </DialogHeader>
        <TaskForm eventId={eventId} people={people} task={task} onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function TaskForm({ eventId, people, task, onSaved }: React.ComponentProps<typeof TaskDialog> & { onSaved: () => void }) {
  const t = useTranslations("family.timeline");
  const { form, submit, errorFor, formError, busy } = useActionForm({
    schema: taskForm,
    defaultValues: { eventId, id: task?.id ?? "", title: task?.title ?? "", due: task?.due ?? "", assignee: task?.assignee ?? "" },
    action: saveTaskAction,
    onSuccess: onSaved,
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field label={t("what")} error={errorFor("title")}>
        <Input maxLength={150} {...form.register("title")} />
      </Field>
      <Field label={t("until")} optional error={errorFor("due")}>
        <DatePicker value={form.watch("due") || null} onValueChange={(due) => form.setValue("due", due ?? "", { shouldDirty: true })} />
      </Field>
      {people.length > 0 ? (
        <Field label={t("who")} error={errorFor("assignee")}>
          <ChoiceSelect value={form.watch("assignee")} onValueChange={(who) => form.setValue("assignee", who, { shouldDirty: true })} options={assignees(people, t("nobody"))} />
        </Field>
      ) : null}
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" loading={busy} className="self-start">
        {t("save")}
      </Button>
    </form>
  );
}

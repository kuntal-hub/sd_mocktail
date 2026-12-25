"use client";

import Link from "next/link";
import * as React from "react";
import { useQuickAction } from "@/components/admin/fields";
import { FormMessage } from "@/components/forms/form-message";
import { useErrorText } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { exportDishesAction, importDishesAction } from "../../actions";
import { MAX_IMPORT_CHARS } from "../../schema";

interface Outcome {
  added: number;
  changed: number;
  unchanged: number;
  problems: { line: number; text: string }[];
  saved: boolean;
}

/** Downloads every dish as a file for Excel or Google Sheets. */
export function ExportDishes() {
  const { run, busy } = useQuickAction();
  return (
    <Button
      variant="secondary"
      loading={busy}
      onClick={() =>
        run(async () => {
          const result = await exportDishesAction();
          if (result.ok) download(result.data, `dishes-${new Date().toISOString().slice(0, 10)}.csv`);
          return result;
        })
      }
    >
      Download the dish list
    </Button>
  );
}

function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const plural = (n: number, what: string) => `${n} ${n === 1 ? what : `${what}s`}`;

/** Reads a file, shows what would change, and saves only after the owner agrees. All lines or none. */
export function ImportDishes() {
  const text = useErrorText();
  const [file, setFile] = React.useState<{ name: string; text: string }>();
  const [outcome, setOutcome] = React.useState<Outcome>();
  const [error, setError] = React.useState<string>();
  const [busy, start] = React.useTransition();

  const send = (content: string, save: boolean) =>
    start(async () => {
      const result = await importDishesAction({ text: content, save }).catch(() => null);
      if (result?.ok) setOutcome(result.data);
      else setError(text(result ? result.error : { messageKey: "errors.offline" }));
    });

  const choose = async (picked: File | undefined) => {
    setOutcome(undefined);
    setError(undefined);
    setFile(undefined);
    if (!picked) return;
    const content = await picked.text();
    if (content.length > MAX_IMPORT_CHARS) return setError(text({ messageKey: "validation.fileSize" }));
    setFile({ name: picked.name, text: content });
    send(content, false);
  };

  const nothing = outcome && !outcome.saved && outcome.problems.length === 0 && outcome.added + outcome.changed === 0;
  return (
    <div className="flex flex-col items-start gap-5">
      <Field label="Your file" help="A CSV file. In Excel choose “Save as” and then “CSV UTF-8”, so Bengali letters stay readable.">
        <input
          type="file"
          accept=".csv,text/csv"
          disabled={busy}
          onChange={(e) => void choose(e.target.files?.[0])}
          className="w-full rounded-crisp border border-line-strong bg-white p-2 file:mr-4 file:min-h-9 file:rounded-pill file:border file:border-solid file:border-forest file:bg-transparent file:px-4 file:font-medium file:text-forest"
        />
      </Field>
      {busy ? <p role="status">Checking the file…</p> : null}
      <FormMessage>{error}</FormMessage>
      {outcome && outcome.problems.length > 0 ? (
        <div role="alert" className="w-full rounded-panel border border-danger/30 bg-danger-bg p-4">
          <h3 className="font-medium text-danger">Nothing was changed. Correct these lines and choose the file again.</h3>
          <ul className="mt-2 flex max-h-80 flex-col gap-1.5 overflow-y-auto">
            {outcome.problems.map((p, i) => (
              <li key={i}>
                <span className="font-medium">Line {p.line}:</span> {p.text}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {outcome && !outcome.saved && outcome.problems.length === 0 && !nothing ? (
        <div className="flex w-full flex-col items-start gap-4 rounded-panel border border-line bg-white p-4">
          <p role="status">
            <span className="font-medium">{file?.name}</span> would add {plural(outcome.added, "dish").replace("dishs", "dishes")} and
            change {outcome.changed}. {outcome.unchanged} stay the same.
          </p>
          <Button loading={busy} onClick={() => file && send(file.text, true)}>
            Save these changes
          </Button>
        </div>
      ) : null}
      {nothing ? <p role="status">The file has the same dishes as your list. There is nothing to change.</p> : null}
      {outcome?.saved ? (
        <>
          <FormMessage tone="success">
            Saved. {outcome.added} added, {outcome.changed} changed.
          </FormMessage>
          <Button asChild variant="secondary">
            <Link href="/admin/catering/dishes">See your dishes</Link>
          </Button>
        </>
      ) : null}
    </div>
  );
}

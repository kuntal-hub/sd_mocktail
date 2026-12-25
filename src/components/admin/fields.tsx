"use client";

import { ArrowDownIcon, ArrowUpIcon, PlusIcon, XIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import type { UseFormRegisterReturn } from "react-hook-form";
import { toast } from "sonner";
import { useErrorText } from "@/components/forms/use-action-form";
import { Button, IconButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { LocalDate } from "@/core/dates";
import { formatINR, parseRupees } from "@/core/money";
import type { Result } from "@/core/result";
import { cn } from "@/lib/utils";

/* Fields that several owner forms share. Panel text is English only (D-046). */

type Aria = Pick<React.AriaAttributes, "aria-describedby" | "aria-invalid" | "aria-label" | "aria-labelledby">;

/**
 * An amount in rupees as the owner types it. An empty field stays empty: it means "no price yet" and
 * is never turned into 0. Commas are added when the field is left.
 */
export function RupeeInput({
  value,
  onValueChange,
  className,
  onBlur,
  ...rest
}: Omit<React.ComponentProps<"input">, "value" | "onChange"> & { value: string; onValueChange: (value: string) => void }) {
  return (
    <span className={cn("relative block", className)}>
      <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-charcoal-muted">
        ₹
      </span>
      <Input
        inputMode="decimal"
        autoComplete="off"
        className="pl-7 text-right tabular-nums"
        {...rest}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        onBlur={(e) => {
          const paise = parseRupees(value);
          const tidy = paise === null ? value : formatINR(paise, { symbol: false });
          if (tidy !== value) onValueChange(tidy);
          onBlur?.(e);
        }}
      />
    </span>
  );
}

export interface Choice<Value extends string = string> {
  value: Value;
  label: string;
}

const NONE = "none"; // the select cannot hold an empty value

/** One of a few choices. `none` adds a first choice for "nothing", which is the empty text. */
export function ChoiceSelect<Value extends string>({
  value,
  onValueChange,
  choices,
  none,
  placeholder,
  className,
  ...rest
}: Aria & {
  id?: string;
  value: Value | "";
  onValueChange: (value: Value) => void;
  choices: readonly Choice<Value>[];
  none?: string;
  placeholder?: string;
  className?: string;
}) {
  return (
    <Select
      value={value === "" ? (none ? NONE : "") : value}
      // Radix also reports "" while its hidden list loads; that is not a choice.
      onValueChange={(v) => v && onValueChange((v === NONE ? "" : v) as Value)}
    >
      <SelectTrigger className={className} {...rest}>
        <SelectValue placeholder={placeholder ?? "Choose"} />
      </SelectTrigger>
      <SelectContent>
        {none ? <SelectItem value={NONE}>{none}</SelectItem> : null}
        {choices.map((c) => (
          <SelectItem key={c.value} value={c.value}>
            {c.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** A yes-or-no with its explanation. */
export function CheckField({
  label,
  help,
  error,
  value,
  onValueChange,
  disabled,
}: {
  label: string;
  help?: React.ReactNode;
  error?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  const id = React.useId();
  return (
    <div className="flex items-start gap-3">
      <Checkbox
        id={id}
        className="mt-1"
        checked={value}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={[help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(" ") || undefined}
        onCheckedChange={(on) => onValueChange(on === true)}
      />
      <div>
        <label htmlFor={id} className="font-medium">
          {label}
        </label>
        {help ? (
          <p id={`${id}-help`} className="text-small text-charcoal-muted">
            {help}
          </p>
        ) : null}
        {error ? (
          <p id={`${id}-error`} role="alert" className="text-small font-medium text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** A day that may stay empty. */
export function DateField({
  label,
  help,
  error,
  value,
  onValueChange,
}: {
  label: string;
  help?: string;
  error?: string;
  value: string;
  onValueChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col items-start gap-1">
      <Field label={label} optional help={help} error={error} className="w-full">
        <DatePicker value={(value || null) as LocalDate | null} onValueChange={(d) => onValueChange(d ?? "")} />
      </Field>
      {value ? (
        <Button type="button" variant="quiet" size="sm" className="px-0" onClick={() => onValueChange("")} aria-label={`Clear “${label}”`}>
          Clear
        </Button>
      ) : null}
    </div>
  );
}

/** The same text in both languages. Without Bengali, customers see the English one. */
export function BothLanguages({
  label,
  en,
  bn,
  enError,
  bnError,
  optional,
  help,
  rows,
}: {
  label: string;
  en: UseFormRegisterReturn;
  bn: UseFormRegisterReturn;
  enError?: string;
  bnError?: string;
  /** the English text may be left out too */
  optional?: boolean;
  help?: string;
  /** more than one line */
  rows?: number;
}) {
  const control = (field: UseFormRegisterReturn, lang?: "bn") =>
    rows ? <Textarea rows={rows} lang={lang} {...field} /> : <Input lang={lang} {...field} />;
  return (
    <>
      <Field label={`${label} in English`} optional={optional} help={help} error={enError}>
        {control(en)}
      </Field>
      <Field
        label={`${label} in Bengali`}
        optional
        help={optional ? undefined : "If this is empty, customers who read Bengali see the English text."}
        error={bnError}
      >
        {control(bn, "bn")}
      </Field>
    </>
  );
}

export interface Pair {
  en: string;
  bn: string;
}

/** A list whose lines are written in both languages, such as "what is included". */
export function PairList({
  legend,
  help,
  itemName,
  value,
  onValueChange,
  errorAt,
  error,
}: {
  legend: string;
  help?: string;
  /** what one line is, for the buttons and for screen readers: "line", "area" */
  itemName: string;
  value: Pair[];
  onValueChange: (value: Pair[]) => void;
  errorAt: (index: number, side: keyof Pair) => string | undefined;
  error?: string;
}) {
  const id = React.useId();
  const list = React.useRef<HTMLUListElement>(null);
  const change = (index: number, side: keyof Pair, text: string) =>
    onValueChange(value.map((p, i) => (i === index ? { ...p, [side]: text } : p)));
  const add = () => {
    onValueChange([...value, { en: "", bn: "" }]);
    setTimeout(() => list.current?.querySelector<HTMLInputElement>("li:last-child input")?.focus());
  };
  return (
    <fieldset aria-describedby={help ? `${id}-help` : undefined} className="flex flex-col gap-3">
      <legend className="font-medium">{legend}</legend>
      {help ? (
        <p id={`${id}-help`} className="text-small text-charcoal-muted">
          {help}
        </p>
      ) : null}
      <ul ref={list} className="flex flex-col gap-3">
        {value.map((pair, i) => {
          const name = `${itemName} ${i + 1}`;
          return (
            <li key={i} className="flex items-start gap-1 border-b border-line pb-3 last:border-b-0 last:pb-0">
              <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                {(["en", "bn"] as const).map((side) => (
                  <Field key={side} label={side === "en" ? "English" : "Bengali"} optional={side === "bn"} error={errorAt(i, side)}>
                    <Input
                      lang={side === "bn" ? "bn" : undefined}
                      aria-label={`${name} in ${side === "en" ? "English" : "Bengali"}`}
                      value={pair[side]}
                      onChange={(e) => change(i, side, e.target.value)}
                    />
                  </Field>
                ))}
              </div>
              <IconButton
                type="button"
                label={`Remove ${name}`}
                className="mt-6.5"
                onClick={() => onValueChange(value.filter((_, j) => j !== i))}
              >
                <XIcon />
              </IconButton>
            </li>
          );
        })}
      </ul>
      {error ? (
        <p role="alert" className="text-small font-medium text-danger">
          {error}
        </p>
      ) : null}
      <Button type="button" variant="secondary" size="sm" className="self-start" onClick={add}>
        <PlusIcon aria-hidden="true" />
        Add {itemName}
      </Button>
    </fieldset>
  );
}

/** Several choices at once from a list. */
export function CheckList({
  legend,
  help,
  empty,
  options,
  value,
  onValueChange,
}: {
  legend: string;
  help?: string;
  empty?: React.ReactNode;
  options: { id: string; name: string }[];
  value: string[];
  onValueChange: (value: string[]) => void;
}) {
  const id = React.useId();
  return (
    <fieldset aria-describedby={help ? `${id}-help` : undefined} className="flex flex-col gap-1">
      <legend className="font-medium">{legend}</legend>
      {help ? (
        <p id={`${id}-help`} className="text-small text-charcoal-muted">
          {help}
        </p>
      ) : null}
      {options.length === 0 ? <p>{empty}</p> : null}
      <div className="grid gap-x-4 sm:grid-cols-2">
        {options.map((o) => (
          <div key={o.id} className="flex min-h-11 items-center gap-3">
            <Checkbox
              id={`${id}-${o.id}`}
              checked={value.includes(o.id)}
              onCheckedChange={(on) => onValueChange(on === true ? [...value, o.id] : value.filter((v) => v !== o.id))}
            />
            <label htmlFor={`${id}-${o.id}`}>{o.name}</label>
          </div>
        ))}
      </div>
    </fieldset>
  );
}

/** Runs an action that needs no question first, and says when it did not work. */
export function useQuickAction() {
  const text = useErrorText();
  const [busy, start] = React.useTransition();
  const run = (action: () => Promise<Result<unknown>>, done?: string) =>
    start(async () => {
      const result = await action().catch(() => null);
      if (!result?.ok) toast.error(text(result ? result.error : { messageKey: "errors.offline" }));
      else if (done) toast.success(done);
    });
  return { run, busy };
}

/** Moves a line of a list one place up or down. */
export function MoveButtons({
  id,
  name,
  first,
  last,
  action,
}: {
  id: string;
  name: string;
  first: boolean;
  last: boolean;
  action: (input: { id: string; direction: "up" | "down" }) => Promise<Result<void>>;
}) {
  const { run, busy } = useQuickAction();
  return (
    <span className="inline-flex shrink-0">
      <IconButton label={`Move ${name} up`} disabled={first || busy} onClick={() => run(() => action({ id, direction: "up" }))}>
        <ArrowUpIcon />
      </IconButton>
      <IconButton label={`Move ${name} down`} disabled={last || busy} onClick={() => run(() => action({ id, direction: "down" }))}>
        <ArrowDownIcon />
      </IconButton>
    </span>
  );
}

/** A choice that narrows a list. It is kept in the address bar, like the search words. */
export function ListFilter({ param, label, choices, all }: { param: string; label: string; choices: Choice[]; all: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const query = useSearchParams();
  return (
    <ChoiceSelect
      aria-label={label}
      className="sm:w-64"
      value={query.get(param) ?? ""}
      none={all}
      choices={choices}
      onValueChange={(value) => {
        const next = new URLSearchParams(query);
        next.delete("page");
        if (value) next.set(param, value);
        else next.delete(param);
        router.push(next.size > 0 ? `${pathname}?${next}` : pathname);
      }}
    />
  );
}

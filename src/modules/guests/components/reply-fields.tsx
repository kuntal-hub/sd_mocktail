"use client";

import { useTranslations } from "next-intl";
import type { UseFormReturn } from "react-hook-form";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/toggle-group";
import { FOOD_WISHES } from "@/core/guests";
import type { ReplyFormValues } from "../schema";

interface Props {
  form: UseFormReturn<ReplyFormValues>;
  errorFor: (name: keyof ReplyFormValues) => string | undefined;
  labels: Record<"attending" | "yes" | "no" | "count" | "food" | "message", string>;
}

/** Coming or not, how many, which food and a message: the same for the guest and for the family. */
export function ReplyFields({ form, errorFor, labels }: Props) {
  const t = useTranslations("guests.reply.foods");
  const attending = form.watch("attending") as string;
  const missing = errorFor("attending");
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <p className="font-medium">{labels.attending}</p>
        <SegmentedControl
          aria-label={labels.attending}
          value={attending}
          onValueChange={(v) => form.setValue("attending", v as "yes" | "no", { shouldValidate: form.formState.isSubmitted })}
          className="self-start"
        >
          <SegmentedControlItem value="yes">{labels.yes}</SegmentedControlItem>
          <SegmentedControlItem value="no">{labels.no}</SegmentedControlItem>
        </SegmentedControl>
        {missing ? (
          <p role="alert" className="text-small font-medium text-danger">
            {missing}
          </p>
        ) : null}
      </div>
      {attending === "yes" ? (
        <>
          <Field label={labels.count} error={errorFor("count")}>
            <Input inputMode="numeric" className="max-w-32" {...form.register("count")} />
          </Field>
          <div className="flex flex-col gap-1.5">
            <p className="font-medium">{labels.food}</p>
            <SegmentedControl
              aria-label={labels.food}
              value={form.watch("food")}
              onValueChange={(v) => form.setValue("food", v as ReplyFormValues["food"])}
              className="self-start"
            >
              {FOOD_WISHES.map((f) => (
                <SegmentedControlItem key={f} value={f}>
                  {t(f)}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          </div>
        </>
      ) : null}
      <Field label={labels.message} optional error={errorFor("message")}>
        <Textarea rows={3} maxLength={500} {...form.register("message")} />
      </Field>
    </>
  );
}

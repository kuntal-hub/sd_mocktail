"use client";

import { Controller, useWatch } from "react-hook-form";
import { CheckField } from "@/components/admin/fields";
import { FormEnd } from "@/components/admin/owner-form";
import { ChoiceSelect, optionsFrom } from "@/components/forms/choice-select";
import { useActionForm } from "@/components/forms/use-action-form";
import { useVersionedSave } from "@/components/forms/use-versioned-save";
import { Field } from "@/components/ui/field";
import { MoneyInput } from "@/components/ui/money-input";
import { saveReferralSettingsAction } from "../../actions";
import { REWARD_KIND_LABELS, REWARD_KINDS } from "../../constants";
import type { ReferralSettings } from "../../queries";
import { referralSettings } from "../../schema";

/** Off until the owner names a reward. */
export function ReferralSettingsForm({ settings }: { settings: ReferralSettings }) {
  const save = useVersionedSave(settings.version);
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: referralSettings,
    defaultValues: settings as never,
    action: (values) => save((version) => saveReferralSettingsAction({ ...(values as object), version })),
  });
  const on = useWatch({ control: form.control, name: "enabled" as never }) as unknown as boolean;
  return (
    <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-5">
      <Controller
        control={form.control}
        name={"enabled" as never}
        render={({ field }) => (
          <CheckField
            label="Reward customers who bring a friend"
            help="Customers then see “Invite friends” with their own code. You decide about every reward yourself."
            value={field.value as unknown as boolean}
            onValueChange={field.onChange as (value: boolean) => void}
          />
        )}
      />
      {on ? (
        <>
          <Controller
            control={form.control}
            name={"rewardKind" as never}
            render={({ field }) => (
              <Field label="What they get" error={errorFor("rewardKind" as never)}>
                <ChoiceSelect value={field.value as string} onValueChange={field.onChange as (value: string) => void} options={optionsFrom(REWARD_KINDS, REWARD_KIND_LABELS)} />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name={"reward" as never}
            render={({ field: { onChange, value, ...field } }) => (
              <Field label="Reward for each friend" help="A friend counts once, when their first event is completed. Rewards already promised keep their amount." error={errorFor("reward" as never)}>
                <MoneyInput {...field} value={value as number | null} onValueChange={onChange as (value: number | null) => void} />
              </Field>
            )}
          />
        </>
      ) : null}
      <FormEnd label="Save" busy={busy} saved={saved} invalid={Object.keys(form.formState.errors).length > 0} formError={formError} />
    </form>
  );
}

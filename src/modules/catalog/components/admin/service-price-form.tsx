"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BothLanguages, CheckField, ChoiceSelect, DateField, RupeeInput } from "@/components/admin/fields";
import { FormEnd, useOwnerForm } from "@/components/admin/owner-form";
import { RuleFields } from "@/components/admin/pricing/rule-fields";
import { PanelSection } from "@/components/panel/section";
import { Field } from "@/components/ui/field";
import { usesPrice } from "@/modules/pricing/rule-input";
import { saveServicePriceAction } from "../../actions";
import { type ServicePriceForm as Values, servicePriceInput } from "../../schema";

const KINDS: { value: Values["kind"]; label: string; help: string }[] = [
  { value: "main", label: "Main price", help: "Used unless the customer chooses another one." },
  { value: "other", label: "Another way to buy it", help: "For example “Half day” beside “Full day”. The customer chooses one." },
  { value: "option", label: "Extra", help: "Something the customer can add to this service, for example “Extra album”." },
];

const REPLACES_MAIN = " The main price you have now becomes another way to buy it.";

/** One price of a service (SRV-04 to SRV-06). */
export function ServicePriceForm({ price, hasMain }: { price: Values; hasMain: boolean }) {
  const router = useRouter();
  const { form, submit, bind, errorFor, ...state } = useOwnerForm({
    schema: servicePriceInput,
    values: price,
    action: saveServicePriceAction,
    onSuccess: () => {
      toast.success("Price saved.");
      router.push(`/admin/services/${price.serviceId}`);
    },
  });
  const kind = bind("kind");
  const rule = bind("rule");
  const needsWord = rule.value.type === "PER_UNIT" || rule.value.type === "QUANTITY_TIERS";
  // The first price of a service is always its main one.
  const kinds = hasMain || price.id ? KINDS : KINDS.filter((k) => k.value !== "other");
  return (
    <form onSubmit={submit} noValidate>
      <PanelSection title="What this price is for">
        <div className="flex flex-col gap-5">
          <Field label="Kind" help={KINDS.find((k) => k.value === kind.value)!.help + (kind.value === "main" && hasMain && price.kind !== "main" ? REPLACES_MAIN : "")} error={errorFor("kind")}>
            <ChoiceSelect {...kind} choices={kinds} />
          </Field>
          <BothLanguages
            label="Name"
            optional={kind.value === "main"}
            help={kind.value === "main" ? "Only needed when there are several prices, for example “Full day”." : undefined}
            en={form.register("nameEn")}
            bn={form.register("nameBn")}
            enError={errorFor("nameEn")}
            bnError={errorFor("nameBn")}
          />
        </div>
      </PanelSection>
      <PanelSection title="Price" description="Customers see the selling price and the additional charge. They never see your costs.">
        <div className="flex flex-col gap-5">
          <RuleFields {...rule} errorFor={(path) => errorFor(`rule.${path}` as "rule.price")} />
          {usesPrice(rule.value.type) ? (
            <Field
              label="What a vendor charges you"
              optional
              help="Only you see this. It counts as a cost, on top of “What it costs you”."
              error={errorFor("vendorRate")}
            >
              <RupeeInput {...bind("vendorRate")} />
            </Field>
          ) : null}
          {needsWord ? (
            <BothLanguages
              label="Word for one piece"
              optional
              help="For example “album” or “chair”."
              en={form.register("unitEn")}
              bn={form.register("unitBn")}
              enError={errorFor("unitEn")}
              bnError={errorFor("unitBn")}
            />
          ) : null}
          <Field
            label="Additional charge"
            optional
            help="Added once, for example for delivery. Customers see it as its own line."
            error={errorFor("additional")}
          >
            <RupeeInput {...bind("additional")} />
          </Field>
          {bind("additional").value ? (
            <BothLanguages
              label="Name of the additional charge"
              optional
              en={form.register("additionalLabelEn")}
              bn={form.register("additionalLabelBn")}
              enError={errorFor("additionalLabelEn")}
              bnError={errorFor("additionalLabelBn")}
            />
          ) : null}
        </div>
      </PanelSection>
      <PanelSection title="When it applies" description="Compared with the day of the event. Leave both empty for every day.">
        <div className="flex flex-col gap-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <DateField label="First day" error={errorFor("validFrom")} {...bind("validFrom")} />
            <DateField label="Last day" error={errorFor("validTo")} {...bind("validTo")} />
          </div>
          <CheckField
            label="In use"
            help="A price that is not in use is kept here, but customers cannot choose it."
            error={errorFor("active")}
            {...bind("active")}
          />
        </div>
      </PanelSection>
      <div className="border-t border-line pt-6">
        <FormEnd label="Save price" {...state} />
      </div>
    </form>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { DecisionButton } from "@/components/admin/decision-button";
import { BothLanguages, CheckField, PairList } from "@/components/admin/fields";
import { FormEnd, useOwnerForm } from "@/components/admin/owner-form";
import { RuleFields } from "@/components/admin/pricing/rule-fields";
import { PanelSection } from "@/components/panel/section";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { RuleType } from "@/core/pricing";
import { archiveZoneAction, saveZoneAction } from "../../actions";
import { type ZoneForm as Values, zoneInput } from "../../schema";

const LIST = "/admin/pricing?view=zones";
/** Kinds of price that work without the customer entering a number. */
const TRANSPORT_TYPES: RuleType[] = ["ON_REQUEST", "FIXED", "PER_PERSON", "GUEST_TIERS", "PER_N_GUESTS", "CUSTOM"];

/** An area you serve, and what transport to it costs (§9.4). */
export function ZoneForm({ zone }: { zone: Values }) {
  const router = useRouter();
  const isNew = zone.id === "";
  const { form, submit, bind, errorFor, ...state } = useOwnerForm({
    schema: zoneInput,
    values: zone,
    action: saveZoneAction,
    onSuccess: () => {
      toast.success("Area saved.");
      router.push(LIST);
    },
  });
  return (
    <form onSubmit={submit} noValidate>
      <PanelSection title="The area">
        <div className="flex flex-col gap-5">
          <BothLanguages
            label="Name"
            en={form.register("nameEn")}
            bn={form.register("nameBn")}
            enError={errorFor("nameEn")}
            bnError={errorFor("nameBn")}
          />
          <PairList
            legend="Places in this area"
            help="Neighbourhoods or towns, for example “Gariahat”."
            itemName="place"
            {...bind("localities")}
            errorAt={(i, side) => errorFor(`localities.${i}.${side}`)}
            error={errorFor("localities")}
          />
          <Field label="PIN codes" optional help="Six digits each, separated by commas." error={errorFor("pinCodes")}>
            <Input inputMode="text" {...form.register("pinCodes")} />
          </Field>
        </div>
      </PanelSection>
      <PanelSection title="Transport" description="Used when a customer chooses this area for the event.">
        <RuleFields
          {...bind("transport")}
          types={TRANSPORT_TYPES}
          label="How is transport charged?"
          errorFor={(path) => errorFor(`transport.${path}` as "transport.price")}
        />
      </PanelSection>
      <PanelSection title="Who sees it">
        <div className="flex flex-col gap-5">
          <CheckField label="In use" help="Without the tick, customers cannot choose this area." {...bind("active")} />
          <CheckField
            label="Show on the “Areas we serve” page"
            help="Only the names and places are shown there, never the transport price."
            {...bind("showPublicly")}
          />
        </div>
      </PanelSection>
      <div className="border-t border-line pt-6">
        <FormEnd label={isNew ? "Add area" : "Save changes"} {...state}>
          {isNew ? null : (
            <DecisionButton
              label="Archive"
              destructive
              title={`Archive “${zone.nameEn}”?`}
              description="It can no longer be chosen and leaves the website. Old bookings keep it."
              done="Archived."
              action={async () => {
                const result = await archiveZoneAction(zone.id);
                if (result.ok) router.push(LIST);
                return result;
              }}
            />
          )}
        </FormEnd>
      </div>
    </form>
  );
}

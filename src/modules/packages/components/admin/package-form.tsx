"use client";

import { XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BothLanguages, CheckField, CheckList, ChoiceSelect, PairList, RupeeInput } from "@/components/admin/fields";
import { FormEnd, useOwnerForm } from "@/components/admin/owner-form";
import { PanelSection } from "@/components/panel/section";
import { Badge } from "@/components/ui/badge";
import { IconButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/command";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { CATERING_TYPES } from "@/core/pricing";
import { COMPONENT_NAMES, TYPE_NAMES } from "@/modules/catering/names";
import type { DishOption } from "@/modules/food/admin-queries";
import { MenuSections } from "@/modules/menus/components/admin/menu-sections";
import { savePackageAction } from "../../actions";
import type { PackageFormChoices, ServiceOption } from "../../admin-queries";
import { PACKAGE_CATEGORIES, PACKAGE_PARTS } from "../../constants";
import { type PackageForm as Values, packageInput } from "../../schema";
import { CATEGORY_NAMES, PART_NAMES } from "./names";

/** Package Builder (PKG-03, PKG-04): what the package is, what is in it, what it costs, what may change. */
export function PackageForm({
  pkg,
  dishes,
  choices,
  check,
}: {
  pkg: Values;
  dishes: DishOption[];
  choices: PackageFormChoices;
  /** The price check of the saved package, shown right above the button */
  check?: React.ReactNode;
}) {
  const router = useRouter();
  const isNew = pkg.id === "";
  const { form, submit, bind, errorFor, ...state } = useOwnerForm({
    schema: packageInput,
    values: pkg,
    action: savePackageAction,
    onSuccess: (id, { nameEn }) => {
      if (!isNew) return;
      toast.success(`“${nameEn}” added as a draft.`);
      router.push(`/admin/packages/${id}`);
    },
  });
  const parts = bind("parts");
  const both = (label: string, name: "name" | "description" | "terms", rows?: number, help?: string) => (
    <BothLanguages
      label={label}
      optional={name !== "name"}
      rows={rows}
      help={help}
      en={form.register(`${name}En`)}
      bn={form.register(`${name}Bn`)}
      enError={errorFor(`${name}En`)}
      bnError={errorFor(`${name}Bn`)}
    />
  );
  const pairs = (name: "inclusions" | "exclusions", legend: string, help: string) => (
    <PairList
      legend={legend}
      help={help}
      itemName="line"
      {...bind(name)}
      errorAt={(i, side) => errorFor(`${name}.${i}.${side}`)}
      error={errorFor(name)}
    />
  );
  return (
    <form onSubmit={submit} noValidate className={isNew ? undefined : "border-t border-line pt-8"}>
      <PanelSection title="About this package">
        <div className="flex flex-col gap-5">
          {both("Name", "name")}
          {both("Description", "description", 3)}
          <Field label="Category" error={errorFor("category")}>
            <ChoiceSelect {...bind("category")} choices={PACKAGE_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_NAMES[c] }))} />
          </Field>
          <CheckList
            legend="Occasions"
            help="Leave all empty when it suits every occasion."
            options={choices.eventTypes}
            {...bind("eventTypeIds")}
          />
          <CheckField label="Featured" help="Shown on the home page and first in the list." {...bind("featured")} />
        </div>
      </PanelSection>

      <PanelSection title="Catering in the package" description="What a customer gets without changing anything.">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Catering type" error={errorFor("cateringType")}>
            <ChoiceSelect
              {...bind("cateringType")}
              onValueChange={(type) => {
                form.setValue("cateringType", type, { shouldDirty: true });
                // An extra that the new type does not sell separately cannot stay.
                const allowed = choices.extras[type].map((e) => e.key);
                form.setValue("components", form.getValues("components").filter((c) => allowed.includes(c.key)));
              }}
              choices={CATERING_TYPES.map((t) => ({ value: t, label: TYPE_NAMES[t] }))}
            />
          </Field>
          <Field label="Number of guests the base price is for" error={errorFor("guests")}>
            <Input inputMode="numeric" {...form.register("guests")} />
          </Field>
          <Field label="Fewest guests" optional error={errorFor("minGuests")}>
            <Input inputMode="numeric" {...form.register("minGuests")} />
          </Field>
          <Field label="Most guests" optional error={errorFor("maxGuests")}>
            <Input inputMode="numeric" {...form.register("maxGuests")} />
          </Field>
        </div>
        <Extras options={choices.extras[bind("cateringType").value]} {...bind("components")} errorFor={(path) => errorFor(`components.${path}` as "components")} />
      </PanelSection>

      <section aria-labelledby="package-menu" className="border-t border-line py-8">
        <h2 id="package-menu" className="mb-1 font-display text-h4 text-forest">
          Menu
        </h2>
        <MenuSections {...bind("sections")} dishes={dishes} errorFor={(path) => errorFor(`sections.${path}` as "sections")} />
      </section>

      <PanelSection title="Services in the package" description="For example decoration or photography. Leave it empty for catering only.">
        <BaseServices options={choices.services} {...bind("services")} errorFor={(path) => errorFor(`services.${path}` as "services")} />
      </PanelSection>

      <PanelSection title="Suggested extras" description="Shown first when a customer adds services.">
        <ServicePicker options={choices.services} {...bind("addOnIds")} />
      </PanelSection>

      <PanelSection title="Price" description="Changes a customer makes are added to or taken off the base price by your normal rates.">
        <div className="flex flex-col gap-5">
          <Money label="Base price" help="For everything above. Leave it empty to show “Price on Request”." {...bind("basePrice")} error={errorFor("basePrice")} />
          <Money
            label="Special rate per plate"
            help="Only if one plate of this package costs something else than your normal rate. It then also counts for more dishes and more guests."
            {...bind("specialPerPlate")}
            error={errorFor("specialPerPlate")}
          />
          <Money
            label="Value of the included services"
            help="Only shown to customers. It does not change the price."
            {...bind("includedServiceValue")}
            error={errorFor("includedServiceValue")}
          />
          <CheckList
            legend="Offers for this package"
            help="The best one that is running is taken off. Your general offers do not count for packages."
            empty="No offers yet. Add them under Pricing Management."
            options={choices.discounts}
            {...bind("discountIds")}
          />
        </div>
      </PanelSection>

      <PanelSection title="What customers may change" description="Services marked “Always included” can never be taken out.">
        <div className="flex flex-col gap-4">
          {PACKAGE_PARTS.map((part) => (
            <CheckField
              key={part}
              {...PART_NAMES[part]}
              value={parts.value[part]}
              onValueChange={(on) => parts.onValueChange({ ...parts.value, [part]: on })}
            />
          ))}
        </div>
      </PanelSection>

      <PanelSection title="What customers read">
        <div className="flex flex-col gap-6">
          {pairs("inclusions", "What is included", "Besides the dishes and services above, for example “Setup and cleaning up”.")}
          {pairs("exclusions", "What is not included", "For example “Hall rent”.")}
          {both("Terms", "terms", 5)}
        </div>
      </PanelSection>

      {check ? <PanelSection title="Price check" description="For the package as it was last saved.">{check}</PanelSection> : null}
      <div className="border-t border-line pt-6">
        <FormEnd label={isNew ? "Add as a draft" : "Save changes"} {...state} />
      </div>
    </form>
  );
}

function Money({
  label,
  help,
  error,
  value,
  onValueChange,
}: {
  label: string;
  help: string;
  error?: string;
  value: string;
  onValueChange: (value: string) => void;
}) {
  return (
    <Field label={label} optional help={help} error={error}>
      <RupeeInput value={value} onValueChange={onValueChange} />
    </Field>
  );
}

/** Extras that the chosen catering type sells separately, such as more serving staff. */
function Extras({
  options,
  value,
  onValueChange,
  errorFor,
}: {
  options: PackageFormChoices["extras"][keyof PackageFormChoices["extras"]];
  value: Values["components"];
  onValueChange: (value: Values["components"]) => void;
  errorFor: (path: string) => string | undefined;
}) {
  if (options.length === 0) return null;
  return (
    <fieldset className="mt-6">
      <legend className="font-medium">Extras in the package</legend>
      <ul className="mt-1 flex flex-col">
        {options.map(({ key, needsQuantity }) => {
          const index = value.findIndex((c) => c.key === key);
          const chosen = value[index];
          return (
            <li key={key} className="flex min-h-13 flex-wrap items-center gap-3">
              <Checkbox
                id={`extra-${key}`}
                checked={index >= 0}
                onCheckedChange={(on) => onValueChange(on === true ? [...value, { key, qty: "" }] : value.filter((c) => c.key !== key))}
              />
              <label htmlFor={`extra-${key}`}>{COMPONENT_NAMES[key]}</label>
              {chosen && needsQuantity ? (
                <Field label={`Number of ${COMPONENT_NAMES[key]}`} className="w-40" error={errorFor(`${index}.qty`)}>
                  <Input
                    inputMode="numeric"
                    value={chosen.qty}
                    onChange={(e) => onValueChange(value.map((c) => (c.key === key ? { ...c, qty: e.target.value } : c)))}
                  />
                </Field>
              ) : null}
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

const serviceOptions = (options: ServiceOption[], taken: string[]) =>
  options
    .filter((s) => !taken.includes(s.id))
    .map((s) => ({ value: s.id, label: s.name, description: s.usable ? undefined : "Not on the website" }));

function BaseServices({
  options,
  value,
  onValueChange,
  errorFor,
}: {
  options: ServiceOption[];
  value: Values["services"];
  onValueChange: (value: Values["services"]) => void;
  errorFor: (path: string) => string | undefined;
}) {
  const change = (index: number, patch: Partial<Values["services"][number]>) =>
    onValueChange(value.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  return (
    <div className="flex flex-col gap-4">
      {value.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {value.map((s, i) => {
            const service = options.find((o) => o.id === s.serviceId);
            const name = service?.name ?? "A service that is archived";
            const rule = service?.rules.find((r) => (s.ruleId ? r.id === s.ruleId : r.isMain));
            return (
              <li key={s.serviceId} className="rounded-panel border border-line bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="flex min-h-11 flex-wrap items-center gap-2 font-medium">
                    {name}
                    {service?.usable ? null : <Badge>Not on the website</Badge>}
                    {service && service.rules.length === 0 ? <Badge>No price yet</Badge> : null}
                  </p>
                  <IconButton type="button" label={`Take ${name} out of the package`} onClick={() => onValueChange(value.filter((_, j) => j !== i))}>
                    <XIcon />
                  </IconButton>
                </div>
                <div className="mt-2 flex flex-wrap items-end gap-4">
                  {service && service.rules.length > 1 ? (
                    <Field label={`Price of ${name}`} className="min-w-48 flex-1">
                      <ChoiceSelect
                        value={s.ruleId}
                        none="Main price"
                        onValueChange={(ruleId) => change(i, { ruleId })}
                        choices={service.rules.filter((r) => !r.isMain).map((r) => ({ value: r.id, label: r.name }))}
                      />
                    </Field>
                  ) : null}
                  {rule?.needsQuantity ? (
                    <Field label={`How many: ${name}`} className="w-40" error={errorFor(`${i}.qty`)}>
                      <Input inputMode="numeric" value={s.qty} onChange={(e) => change(i, { qty: e.target.value })} />
                    </Field>
                  ) : null}
                </div>
                <div className="mt-3">
                  <CheckField label="Always included" value={s.required} onValueChange={(required) => change(i, { required })} />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p>No services. The package is catering only.</p>
      )}
      <Combobox
        value={null}
        placeholder="Add a service"
        searchPlaceholder="Search services"
        aria-label="Add a service to the package"
        options={serviceOptions(options, value.map((s) => s.serviceId))}
        onValueChange={(id) => id && onValueChange([...value, { serviceId: id, ruleId: "", qty: "", required: false }])}
      />
    </div>
  );
}

function ServicePicker({ options, value, onValueChange }: { options: ServiceOption[]; value: string[]; onValueChange: (value: string[]) => void }) {
  return (
    <div className="flex flex-col gap-4">
      {value.length > 0 ? (
        <ul className="flex flex-col divide-y divide-line border-y border-line">
          {value.map((id) => {
            const name = options.find((o) => o.id === id)?.name ?? "A service that is archived";
            return (
              <li key={id} className="flex items-center justify-between gap-3 py-1">
                {name}
                <IconButton type="button" label={`Take ${name} out of the suggestions`} onClick={() => onValueChange(value.filter((v) => v !== id))}>
                  <XIcon />
                </IconButton>
              </li>
            );
          })}
        </ul>
      ) : null}
      <Combobox
        value={null}
        placeholder="Add a suggestion"
        searchPlaceholder="Search services"
        aria-label="Add a suggested extra"
        options={serviceOptions(options, value)}
        onValueChange={(id) => id && onValueChange([...value, id])}
      />
    </div>
  );
}

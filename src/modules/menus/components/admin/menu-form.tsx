"use client";

import { ArrowDownIcon, ArrowUpIcon, PlusIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { BothLanguages, CheckField, ChoiceSelect } from "@/components/admin/fields";
import { FormEnd, useOwnerForm } from "@/components/admin/owner-form";
import { PanelSection } from "@/components/panel/section";
import { Badge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/command";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { CATERING_TYPES } from "@/core/pricing";
import { TYPE_NAMES } from "@/modules/catering/names";
import type { DishOption } from "@/modules/food/admin-queries";
import { dishChoices } from "@/modules/food/components/admin/dish-form";
import { saveMenuTemplateAction } from "../../actions";
import type { SlotRule } from "../../constants";
import { type MenuTemplateForm as Values, menuTemplateInput } from "../../schema";

type Section = Values["sections"][number];
type Slot = Section["slots"][number];

const RULES: { value: SlotRule; label: string }[] = [
  { value: "single", label: "One dish" },
  { value: "choose_one", label: "The customer chooses one" },
  { value: "alternatives", label: "Served side by side" },
];
const RULE_HELP: Record<SlotRule, string> = {
  single: "Everyone gets this dish.",
  choose_one: "The marked dish is served unless the customer chooses another one.",
  alternatives: "The ticked dishes are all served, for example a vegetarian one beside the meat. Together they count as one item.",
};

let counter = 0;
const newKey = (kind: string) => `${kind}-${Date.now().toString(36)}${(counter++).toString(36)}`;
const emptySlot = (): Slot => ({ key: newKey("place"), rule: "single", options: [], noteEn: "", noteBn: "" });

/** Counts like the pricing engine: a place is one item when a served dish of it counts (MENU-02). */
const counted = (sections: Section[], dishes: Map<string, DishOption>) =>
  sections
    .flatMap((s) => s.slots)
    .filter((s) => s.options.some((o) => (o.isDefault || s.rule === "single") && dishes.get(o.menuItemId)?.countsTowardSlab)).length;

/** Menu Builder (MENU-01 to MENU-04). */
export function MenuForm({ menu, dishes }: { menu: Values; dishes: DishOption[] }) {
  const router = useRouter();
  const isNew = menu.id === "";
  const { form, submit, bind, errorFor, ...state } = useOwnerForm({
    schema: menuTemplateInput,
    values: menu,
    action: saveMenuTemplateAction,
    onSuccess: (id, { nameEn }) => {
      if (!isNew) return;
      toast.success(`“${nameEn}” added as a draft.`);
      router.push(`/admin/menus/${id}`);
    },
  });
  const byId = React.useMemo(() => new Map(dishes.map((d) => [d.id, d])), [dishes]);
  const sections = bind("sections");
  const places = sections.value.reduce((n, s) => n + s.slots.length, 0);
  const items = counted(sections.value, byId);
  const change = (index: number, patch: Partial<Section>) =>
    sections.onValueChange(sections.value.map((s, i) => (i === index ? { ...s, ...patch } : s)));

  return (
    <form onSubmit={submit} noValidate className={isNew ? undefined : "border-t border-line pt-8"}>
      <PanelSection title="About this menu">
        <div className="flex flex-col gap-5">
          <BothLanguages
            label="Name"
            en={form.register("nameEn")}
            bn={form.register("nameBn")}
            enError={errorFor("nameEn")}
            bnError={errorFor("nameBn")}
          />
          <BothLanguages
            label="Description"
            optional
            rows={2}
            en={form.register("descriptionEn")}
            bn={form.register("descriptionBn")}
            enError={errorFor("descriptionEn")}
            bnError={errorFor("descriptionBn")}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Suggested catering type" optional error={errorFor("suggestedCateringType")}>
              <ChoiceSelect
                {...bind("suggestedCateringType")}
                none="No suggestion"
                choices={CATERING_TYPES.map((t) => ({ value: t, label: TYPE_NAMES[t] }))}
              />
            </Field>
            <Field label="Suggested number of guests" optional error={errorFor("suggestedGuests")}>
              <Input inputMode="numeric" {...form.register("suggestedGuests")} />
            </Field>
          </div>
          <CheckField label="Featured" help="Shown first where customers choose a menu." {...bind("featured")} />
        </div>
      </PanelSection>

      <section aria-labelledby="menu-dishes" className="border-t border-line py-8">
        <h2 id="menu-dishes" className="font-display text-h4 text-forest">
          Dishes
        </h2>
        <p role="status" className="mb-5 max-w-measure text-charcoal-muted">
          {places === 1 ? "1 place" : `${places} places`} on the menu, {items === 1 ? "1 item" : `${items} items`} for the plate rate.
          Live counters and dishes marked “Not counted” are left out.
        </p>
        <div className="flex flex-col gap-6">
          {sections.value.map((section, i) => (
            <SectionEditor
              key={section.key}
              section={section}
              first={i === 0}
              last={i === sections.value.length - 1}
              dishes={dishes}
              byId={byId}
              errorFor={(path) => errorFor(`sections.${i}.${path}` as "sections")}
              onChange={(patch) => change(i, patch)}
              onMove={(step) => sections.onValueChange(swap(sections.value, i, i + step))}
              onRemove={() => sections.onValueChange(sections.value.filter((_, j) => j !== i))}
            />
          ))}
          <Button
            type="button"
            variant="secondary"
            className="self-start"
            onClick={() => sections.onValueChange([...sections.value, { key: newKey("part"), titleEn: "", titleBn: "", slots: [emptySlot()] }])}
          >
            <PlusIcon aria-hidden="true" />
            Add a part of the menu
          </Button>
        </div>
      </section>
      <div className="border-t border-line pt-6">
        <FormEnd label={isNew ? "Add as a draft" : "Save changes"} {...state} />
      </div>
    </form>
  );
}

function swap<T>(list: T[], a: number, b: number): T[] {
  const next = [...list];
  if (b >= 0 && b < next.length) [next[a], next[b]] = [next[b]!, next[a]!];
  return next;
}

function SectionEditor({
  section,
  first,
  last,
  dishes,
  byId,
  errorFor,
  onChange,
  onMove,
  onRemove,
}: {
  section: Section;
  first: boolean;
  last: boolean;
  dishes: DishOption[];
  byId: Map<string, DishOption>;
  errorFor: (path: string) => string | undefined;
  onChange: (patch: Partial<Section>) => void;
  onMove: (step: -1 | 1) => void;
  onRemove: () => void;
}) {
  const name = section.titleEn || "this part";
  const setSlot = (index: number, patch: Partial<Slot>) =>
    onChange({ slots: section.slots.map((s, i) => (i === index ? { ...s, ...patch } : s)) });
  return (
    <section aria-label={name} className="rounded-panel border border-line bg-white p-4 md:p-6">
      <div className="flex flex-wrap items-start gap-4">
        <Field label="Title in English" className="min-w-48 flex-1" error={errorFor("titleEn")}>
          <Input value={section.titleEn} onChange={(e) => onChange({ titleEn: e.target.value })} />
        </Field>
        <Field label="Title in Bengali" optional className="min-w-48 flex-1" error={errorFor("titleBn")}>
          <Input lang="bn" value={section.titleBn} onChange={(e) => onChange({ titleBn: e.target.value })} />
        </Field>
        <span className="inline-flex sm:mt-6.5">
          <Move name={name} first={first} last={last} onMove={onMove} />
          <IconButton type="button" label={`Remove ${name} with its dishes`} onClick={onRemove}>
            <XIcon />
          </IconButton>
        </span>
      </div>
      <ol className="mt-5 divide-y divide-line border-y border-line">
        {section.slots.map((slot, i) => (
          <SlotEditor
            key={slot.key}
            number={i + 1}
            slot={slot}
            last={i === section.slots.length - 1}
            dishes={dishes}
            byId={byId}
            error={errorFor(`slots.${i}.options`)}
            onChange={(patch) => setSlot(i, patch)}
            onMove={(step) => onChange({ slots: swap(section.slots, i, i + step) })}
            onRemove={() => onChange({ slots: section.slots.filter((_, j) => j !== i) })}
          />
        ))}
      </ol>
      <Button type="button" variant="secondary" size="sm" className="mt-4" onClick={() => onChange({ slots: [...section.slots, emptySlot()] })}>
        <PlusIcon aria-hidden="true" />
        Add a place
      </Button>
    </section>
  );
}

function SlotEditor({
  number,
  slot,
  last,
  dishes,
  byId,
  error,
  onChange,
  onMove,
  onRemove,
}: {
  number: number;
  slot: Slot;
  last: boolean;
  dishes: DishOption[];
  byId: Map<string, DishOption>;
  error?: string;
  onChange: (patch: Partial<Slot>) => void;
  onMove: (step: -1 | 1) => void;
  onRemove: () => void;
}) {
  const id = React.useId();
  const { rule, options } = slot;
  const place = `place ${number}`;
  const names = options.map((o) => byId.get(o.menuItemId)?.nameEn ?? "a dish that is archived");
  const several = rule !== "single";

  const setRule = (next: SlotRule) => {
    // Exactly one dish is served by "one dish" and "chooses one"; side by side starts with all of them.
    const served = Math.max(options.findIndex((o) => o.isDefault), 0);
    onChange({ rule: next, options: options.map((o, i) => ({ ...o, isDefault: next === "alternatives" || i === served })) });
  };
  const add = (menuItemId: string) => {
    if (rule === "single") return onChange({ options: [{ menuItemId, isDefault: true }] });
    onChange({ options: [...options, { menuItemId, isDefault: rule === "alternatives" || options.length === 0 }] });
  };
  const remove = (index: number) => {
    const rest = options.filter((_, i) => i !== index);
    const lost = rest.length > 0 && !rest.some((o) => o.isDefault);
    onChange({ options: lost ? rest.map((o, i) => ({ ...o, isDefault: i === 0 })) : rest });
  };

  return (
    <li className="flex flex-col gap-3 py-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="w-6 font-medium text-charcoal-muted tabular-nums">{number}</span>
        <ChoiceSelect aria-label={`Kind of ${place}`} className="w-60" value={rule} onValueChange={setRule} choices={RULES} />
        <div className="min-w-52 flex-1">
          <Combobox
            value={rule === "single" ? (options[0]?.menuItemId ?? null) : null}
            placeholder={several ? "Add a dish" : "Choose a dish"}
            searchPlaceholder="Search in English or Bengali"
            aria-label={`${several ? "Add a dish to" : "Dish for"} ${place}${!several && names[0] ? `: ${names[0]}` : ""}`}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            options={dishChoices(several ? dishes.filter((d) => !options.some((o) => o.menuItemId === d.id)) : dishes)}
            onValueChange={(dish) => dish && add(dish)}
          />
        </div>
        <span className="inline-flex">
          <Move name={place} first={number === 1} last={last} onMove={onMove} />
          <IconButton type="button" label={`Remove ${place}`} onClick={onRemove}>
            <XIcon />
          </IconButton>
        </span>
      </div>
      {several ? (
        <fieldset className="pl-9">
          <legend className="text-small text-charcoal-muted">{RULE_HELP[rule]}</legend>
          <ul className="mt-1 flex flex-col">
            {options.map((o, i) => (
              <li key={o.menuItemId} className="flex min-h-11 items-center gap-3">
                {rule === "alternatives" ? (
                  <Checkbox
                    id={`${id}-${o.menuItemId}`}
                    checked={o.isDefault}
                    onCheckedChange={(on) => onChange({ options: options.map((x, j) => (j === i ? { ...x, isDefault: on === true } : x)) })}
                  />
                ) : (
                  <input
                    type="radio"
                    id={`${id}-${o.menuItemId}`}
                    name={`${id}-served`}
                    className="size-5 accent-forest"
                    checked={o.isDefault}
                    onChange={() => onChange({ options: options.map((x, j) => ({ ...x, isDefault: j === i })) })}
                  />
                )}
                <label htmlFor={`${id}-${o.menuItemId}`}>{names[i]}</label>
                <DishNotes dish={byId.get(o.menuItemId)} />
                <IconButton type="button" label={`Take ${names[i]} out of ${place}`} onClick={() => remove(i)}>
                  <XIcon />
                </IconButton>
              </li>
            ))}
          </ul>
        </fieldset>
      ) : options[0] ? (
        <div className="pl-9 empty:hidden">
          <DishNotes dish={byId.get(options[0].menuItemId)} />
        </div>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="pl-9 text-small font-medium text-danger">
          {error}
        </p>
      ) : null}
    </li>
  );
}

function DishNotes({ dish }: { dish: DishOption | undefined }) {
  const notes = dish
    ? [dish.premium && "Premium", !dish.countsTowardSlab && "Not counted", !dish.usable && "Not available now"].filter((n) => n !== false)
    : ["Archived: choose another dish"];
  if (notes.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      {notes.map((n) => (
        <Badge key={n}>{n}</Badge>
      ))}
    </span>
  );
}

function Move({ name, first, last, onMove }: { name: string; first: boolean; last: boolean; onMove: (step: -1 | 1) => void }) {
  return (
    <>
      <IconButton type="button" label={`Move ${name} up`} disabled={first} onClick={() => onMove(-1)}>
        <ArrowUpIcon />
      </IconButton>
      <IconButton type="button" label={`Move ${name} down`} disabled={last} onClick={() => onMove(1)}>
        <ArrowDownIcon />
      </IconButton>
    </>
  );
}

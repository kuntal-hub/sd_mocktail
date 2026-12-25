"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BothLanguages, CheckField, ChoiceSelect } from "@/components/admin/fields";
import { FormEnd, useOwnerForm } from "@/components/admin/owner-form";
import { PanelSection } from "@/components/panel/section";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { CATERING_TYPES } from "@/core/pricing";
import { TYPE_NAMES } from "@/modules/catering/names";
import type { DishOption } from "@/modules/food/admin-queries";
import { saveMenuTemplateAction } from "../../actions";
import { type MenuTemplateForm as Values, menuTemplateInput } from "../../schema";
import { MenuSections } from "./menu-sections";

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
        <h2 id="menu-dishes" className="mb-1 font-display text-h4 text-forest">
          Dishes
        </h2>
        <MenuSections {...bind("sections")} dishes={dishes} errorFor={(path) => errorFor(`sections.${path}` as "sections")} />
      </section>
      <div className="border-t border-line pt-6">
        <FormEnd label={isNew ? "Add as a draft" : "Save changes"} {...state} />
      </div>
    </form>
  );
}

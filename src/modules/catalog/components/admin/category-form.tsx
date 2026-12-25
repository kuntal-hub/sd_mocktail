"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BothLanguages, CheckField } from "@/components/admin/fields";
import { FormEnd, useOwnerForm } from "@/components/admin/owner-form";
import { saveCategoryAction } from "../../actions";
import { type CategoryInput, categoryInput } from "../../schema";

/** Adds or changes a category or subcategory (SRV-01). */
export function CategoryForm({ category }: { category: CategoryInput }) {
  const router = useRouter();
  const isNew = category.id === "";
  const { form, submit, bind, errorFor, ...state } = useOwnerForm({
    schema: categoryInput,
    values: category,
    action: saveCategoryAction,
    onSuccess: (_id, { nameEn }) => {
      if (!isNew) return;
      toast.success(`“${nameEn}” added.`);
      router.push("/admin/service-categories");
    },
  });
  return (
    <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-5">
      <BothLanguages
        label="Name"
        en={form.register("nameEn")}
        bn={form.register("nameBn")}
        enError={errorFor("nameEn")}
        bnError={errorFor("nameBn")}
      />
      <BothLanguages
        label="Short description"
        optional
        help="One or two sentences, shown under the name on the website."
        rows={2}
        en={form.register("summaryEn")}
        bn={form.register("summaryBn")}
        enError={errorFor("summaryEn")}
        bnError={errorFor("summaryBn")}
      />
      <CheckField label="Show on the website" help="A hidden category hides its services too." {...bind("active")} />
      <FormEnd label={isNew ? "Add" : "Save changes"} {...state} />
    </form>
  );
}

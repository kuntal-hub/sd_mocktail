"use client";

import Link from "next/link";
import * as React from "react";
import { toast } from "sonner";
import { DecisionButton } from "@/components/admin/decision-button";
import { BothLanguages, CheckField, MoveButtons } from "@/components/admin/fields";
import { FormEnd, useOwnerForm } from "@/components/admin/owner-form";
import { StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { archiveDishCategoryAction, moveDishCategoryAction, saveDishCategoryAction } from "../../actions";
import type { DishCategoryRow } from "../../admin-queries";
import { dishCategoryInput } from "../../schema";
import { DishThumb } from "./dish-thumb";

/** The dish categories in menu order (FOOD-02). */
export function DishCategories({ categories }: { categories: DishCategoryRow[] }) {
  return (
    <ul className="divide-y divide-line rounded-panel border border-line bg-white">
      {categories.map((c, i) => (
        <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-4">
          <div className="flex min-w-0 flex-1 basis-64 items-center gap-4">
            <DishThumb imageUrl={null} kind={c.illustrationKey} />
            <div className="min-w-0">
              <h2 className="font-sans text-body font-medium">{c.nameEn}</h2>
              <p className="text-small text-charcoal-muted">
                {c.nameBn ? <span lang="bn">{c.nameBn}</span> : "No Bengali name yet"}
                {" · "}
                <Link href={`/admin/catering/dishes?category=${c.id}`} className="underline underline-offset-4">
                  {c.dishes === 1 ? "1 dish" : `${c.dishes} dishes`}
                </Link>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {c.active ? null : <StatusPill tone="neutral">Hidden</StatusPill>}
            <CategoryDialog category={c} />
            <MoveButtons id={c.id} name={c.nameEn} first={i === 0} last={i === categories.length - 1} action={moveDishCategoryAction} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function CategoryDialog({ category }: { category?: DishCategoryRow }) {
  const [open, setOpen] = React.useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={category ? "secondary" : "primary"} size={category ? "sm" : "md"} aria-label={category ? `Change ${category.nameEn}` : undefined}>
          {category ? "Change" : "Add category"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{category ? category.nameEn : "Add category"}</DialogTitle>
          <DialogDescription>Categories group the dishes on the menu.</DialogDescription>
        </DialogHeader>
        <CategoryForm category={category} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function CategoryForm({ category, onDone }: { category?: DishCategoryRow; onDone: () => void }) {
  const { form, submit, bind, errorFor, ...state } = useOwnerForm({
    schema: dishCategoryInput,
    values: {
      id: category?.id ?? "",
      version: category?.version ?? 0,
      nameEn: category?.nameEn ?? "",
      nameBn: category?.nameBn ?? "",
      active: category?.active ?? true,
    },
    action: saveDishCategoryAction,
    onSuccess: () => {
      toast.success(category ? "Category saved." : "Category added.");
      onDone();
    },
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <BothLanguages
        label="Name"
        en={form.register("nameEn")}
        bn={form.register("nameBn")}
        enError={errorFor("nameEn")}
        bnError={errorFor("nameBn")}
      />
      <CheckField label="Show to customers" {...bind("active")} />
      <FormEnd label={category ? "Save changes" : "Add category"} {...state}>
        {category && category.dishes === 0 ? (
          <DecisionButton
            label="Archive"
            destructive
            title={`Archive “${category.nameEn}”?`}
            description="It disappears from your lists and from the menu."
            done="Archived."
            action={async () => {
              const result = await archiveDishCategoryAction(category.id);
              if (result.ok) onDone();
              return result;
            }}
          />
        ) : null}
      </FormEnd>
    </form>
  );
}

"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { toast } from "sonner";
import { useErrorText } from "@/components/forms/use-action-form";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PriceDisplay, type PriceView } from "@/components/ui/price/price-display";
import { formatDate } from "@/core/dates";
import type { Result } from "@/core/result";
import { Link } from "@/lib/i18n/navigation";
import { deleteMenuAction, duplicateMenuAction, renameMenuAction } from "../actions";
import type { SavedPrice } from "../draft";
import type { SavedMenuRow } from "../queries";

export const savedPriceView = (price: SavedPrice): PriceView =>
  price.status === "ON_REQUEST" || price.totalPaise === null
    ? { status: "ON_REQUEST" }
    : price.status === "PARTIAL"
      ? { status: "PARTIAL", total: price.totalPaise, onRequest: [] }
      : { status: "PRICED", total: price.totalPaise };

/** Says what the server did; a failure is told and thrown, so a dialog stays open with what was typed. */
export function useListAction() {
  const text = useErrorText();
  return async (work: Promise<Result<unknown>>, done: string) => {
    const result = await work.catch(() => null);
    if (result?.ok) return void toast.success(done);
    const message = text(result ? result.error : { messageKey: "errors.offline" });
    toast.error(message);
    throw new Error(message);
  };
}

export function SavedMenus({ menus }: { menus: SavedMenuRow[] }) {
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {menus.map((menu) => (
        <MenuCard key={menu.id} menu={menu} />
      ))}
    </ul>
  );
}

function MenuCard({ menu }: { menu: SavedMenuRow }) {
  const t = useTranslations("builder");
  const types = useTranslations("pricing.cateringTypes");
  const locale = useLocale() as "en" | "bn";
  const run = useListAction();
  const [busy, setBusy] = React.useState(false);
  const name = menu.name || t("menu.unnamed");
  const copy = async () => {
    setBusy(true);
    await run(duplicateMenuAction(menu.id), t("list.duplicated")).catch(() => undefined);
    setBusy(false);
  };
  return (
    <li className="flex flex-col gap-4 rounded-panel border border-line bg-white p-5">
      <div>
        <h2 className="font-display text-h4 text-forest">
          <Link href={`/build/menu/${menu.id}`} className="underline-offset-4 hover:underline">
            {name}
          </Link>
        </h2>
        <p className="text-small text-charcoal-muted">
          {[t("list.facts", { dishes: menu.dishes }), menu.guests ? t("preview.guests", { count: menu.guests }) : t("list.noGuests"), types(menu.cateringType)].join(" · ")}
        </p>
        <p className="text-small text-charcoal-muted">{t("list.changed", { date: formatDate(new Date(menu.changedAt), locale) })}</p>
      </div>
      {menu.price ? <PriceDisplay price={savedPriceView(menu.price)} /> : <p className="text-charcoal-muted">{t("list.incomplete")}</p>}
      <div className="mt-auto flex flex-wrap items-center gap-x-1 gap-y-2 border-t border-line pt-4">
        <Button asChild size="sm" className="mr-2">
          <Link href={`/build/menu/${menu.id}`} aria-label={`${t("list.open")}: ${name}`}>
            {t("list.open")}
          </Link>
        </Button>
        <Button asChild variant="quiet" size="sm" className="px-2.5">
          <Link href={`/account/menus/${menu.id}/share`} aria-label={`${t("share.button")}: ${name}`}>
            {t("share.button")}
          </Link>
        </Button>
        <Button asChild variant="quiet" size="sm" className="px-2.5">
          <Link href={`/account/designs/menu-cards/new?menu=${menu.id}`} aria-label={`${t("list.card")}: ${name}`}>
            {t("list.card")}
          </Link>
        </Button>
        <Rename id={menu.id} name={menu.name} />
        <Button variant="quiet" size="sm" className="px-2.5" loading={busy} onClick={copy}>
          {t("list.duplicate")}
        </Button>
        <ConfirmDialog
          title={t("list.deleteTitle", { name })}
          description={t("list.deleteBody")}
          confirmLabel={t("list.delete")}
          destructive
          trigger={
            <Button variant="quiet" size="sm" className="px-2.5 text-danger">
              {t("list.delete")}
            </Button>
          }
          onConfirm={() => run(deleteMenuAction(menu.id), t("list.deleted"))}
        />
      </div>
    </li>
  );
}

function Rename({ id, name }: { id: string; name: string }) {
  const t = useTranslations("builder");
  const run = useListAction();
  const [open, setOpen] = React.useState(false);
  const [text, setText] = React.useState(name);
  const [busy, setBusy] = React.useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    await run(renameMenuAction(id, text), t("list.renamed")).then(
      () => setOpen(false),
      () => undefined,
    );
    setBusy(false);
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setText(name);
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="quiet" size="sm" className="px-2.5">
          {t("list.rename")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>{t("list.renameTitle")}</DialogTitle>
            <DialogDescription className="sr-only">{t("menu.name")}</DialogDescription>
          </DialogHeader>
          <Field label={t("menu.name")}>
            <Input value={text} maxLength={80} onChange={(e) => setText(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button type="submit" loading={busy}>
              {t("list.rename")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

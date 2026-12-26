"use client";

import { CheckIcon, CloudOffIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { useErrorText } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { formatINR } from "@/core/money";
import { Link, useRouter } from "@/lib/i18n/navigation";
import { cn } from "@/lib/utils";
import { hasUnsaved } from "@/store/draft-slice";
import { samePrice } from "../../draft";
import { useBuilder } from "./builder-context";

/** Save, or the plain fact that everything is saved. Nothing here says "Saved" before the server does. */
export function SaveControl({ className }: { className?: string }) {
  const t = useTranslations("builder.save");
  const { setup, state, saved, save } = useBuilder();
  if (setup.viewer === "other") return null;
  if (setup.viewer === "guest" || state.status === "signedOut") {
    return (
      <SignInToSave>
        <Button className={cn("w-full", className)}>{t("save")}</Button>
      </SignInToSave>
    );
  }
  if (saved) {
    return (
      <p className={cn("flex min-h-11 items-center justify-center gap-2 font-medium text-success", className)}>
        <CheckIcon className="size-5" aria-hidden="true" />
        {t("saved")}
      </p>
    );
  }
  return (
    <Button className={cn("w-full", className)} loading={state.status === "saving"} onClick={save}>
      {t("save")}
    </Button>
  );
}

/** Guests keep working without an account; the draft is saved by itself once they have signed in. */
export function SignInToSave({ children }: { children: React.ReactNode }) {
  const t = useTranslations("builder.signInDialog");
  const router = useRouter();
  const { keepForSignIn } = useBuilder();
  const go = (path: "/login" | "/register") => {
    keepForSignIn();
    router.push({ pathname: path, query: { next: window.location.pathname } });
  };
  return (
    <Dialog>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("body")}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={() => go("/register")}>
            {t("register")}
          </Button>
          <Button onClick={() => go("/login")}>{t("signIn")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** One quiet line in the top bar, read out when it changes. */
export function SaveStatus({ className }: { className?: string }) {
  const t = useTranslations("builder.save");
  const { setup, state, saved } = useBuilder();
  const unsaved = hasUnsaved(state);
  let text = "";
  if (state.status === "saving") text = t("saving");
  else if (saved) text = t("saved");
  else if (setup.viewer !== "customer" || state.status === "offline" || state.status === "signedOut") text = unsaved ? t("keptHere") : "";
  else text = state.recordId ? t("unsaved") : t("notSaved");
  return (
    <p role="status" data-testid="save-status" className={cn("flex items-center gap-1.5 text-small", saved ? "text-success" : "text-charcoal-muted", className)}>
      {saved ? <CheckIcon className="size-4" aria-hidden="true" /> : state.status === "offline" ? <CloudOffIcon className="size-4" aria-hidden="true" /> : null}
      {text}
    </p>
  );
}

/** Everything the person has to know or decide: conflict, no connection, prices that changed. */
export function Notices({ children }: { children?: React.ReactNode }) {
  const t = useTranslations("builder");
  const locale = useLocale();
  const errorText = useErrorText();
  const { setup, state, result, priceUpdated, save, saveAsNew, openServerVersion, edit } = useBuilder();
  const { status } = state;
  const name = state.draft.name || t("menu.unnamed");
  const was = setup.record?.price ?? null;
  const pricesMoved = was !== null && state.rev === setup.record?.clientRev && result.issues.length === 0 && !samePrice(was, result);
  const start = setup.start;
  /** The plan was sent, perhaps from another tab or device: it does not change any more. */
  const sent = state.problem?.messageKey === "builder.errors.sent";
  return (
    <div className="flex flex-col gap-3 empty:hidden" lang={locale}>
      {setup.viewer === "other" ? <Notice>{t("save.customersOnly")}</Notice> : null}
      {status === "conflict" ? (
        <Notice tone="warning" title={t("conflict.title")}>
          {t("conflict.body")}
          <Actions>
            <Button size="sm" onClick={openServerVersion}>
              {t("conflict.useOther")}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => saveAsNew(t("save.copyName", { name }))}>
              {t("conflict.keepMine")}
            </Button>
          </Actions>
        </Notice>
      ) : null}
      {status === "gone" ? (
        <Notice tone="warning">
          {sent ? errorText(state.problem!) : t("save.gone")}
          <Actions>
            {sent ? (
              <Button size="sm" asChild>
                <Link href="/account/bookings" prefetch={false}>
                  {t("save.openBookings")}
                </Link>
              </Button>
            ) : null}
            <Button size="sm" variant={sent ? "secondary" : "primary"} onClick={() => saveAsNew()}>
              {t("save.saveAgain")}
            </Button>
          </Actions>
        </Notice>
      ) : null}
      {status === "offline" ? <Notice tone="warning">{t("save.offline")}</Notice> : null}
      {status === "signedOut" && setup.viewer === "customer" ? <Notice tone="warning">{t("save.signedOut")}</Notice> : null}
      {status === "failed" ? (
        <Notice tone="warning">
          {t("save.failed")} {state.problem && state.problem.messageKey !== "errors.offline" ? errorText(state.problem) : null}
          <Actions>
            <Button size="sm" variant="secondary" onClick={save}>
              {t("save.retry")}
            </Button>
          </Actions>
        </Notice>
      ) : null}
      {state.origin === "restored" && hasUnsaved(state) && status === "idle" ? <Notice>{t("save.restored")}</Notice> : null}
      {state.origin === "waiting" && start && hasUnsaved(state) ? (
        <Notice>
          {t("start.waiting")}
          <Actions>
            <Button size="sm" variant="secondary" onClick={() => edit(() => ({ ...start }), { kind: "replaced" })}>
              {t("start.useChosen")}
            </Button>
          </Actions>
        </Notice>
      ) : null}
      {priceUpdated ? (
        <Notice>{result.totalPaise === null ? t("price.updatedOnRequest") : t("price.updated", { amount: formatINR(result.totalPaise) })}</Notice>
      ) : null}
      {pricesMoved && !priceUpdated ? (
        <Notice>{t("price.since", { before: was.totalPaise === null ? t("list.incomplete") : formatINR(was.totalPaise) })}</Notice>
      ) : null}
      {children}
    </div>
  );
}

export function Notice({ tone = "info", title, children }: { tone?: "info" | "warning"; title?: string; children: React.ReactNode }) {
  return (
    <div
      role={tone === "warning" ? "alert" : "status"}
      className={cn("rounded-crisp border-l-4 px-4 py-3", tone === "warning" ? "border-warning bg-warning-bg" : "border-info bg-info-bg")}
    >
      {title ? <p className="font-medium">{title}</p> : null}
      <div className="text-small sm:text-body">{children}</div>
    </div>
  );
}
export const Actions = ({ children }: { children: React.ReactNode }) => <div className="mt-3 flex flex-wrap gap-2">{children}</div>;

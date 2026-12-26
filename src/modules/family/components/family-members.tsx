"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { ChoiceSelect } from "@/components/forms/choice-select";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { FAMILY_PERMISSIONS, type FamilyPermission } from "@/core/family";
import { useRouter } from "@/lib/i18n/navigation";
import { CopyLink } from "@/modules/guests/components/copy-link";
import { useListAction } from "@/modules/menus/components/saved-menus";
import { inviteMemberAction, leaveEventAction, removeMemberAction, setPermissionAction, shareBudgetAction, shareMenuWithFamilyAction } from "../actions";
import type { MemberRow } from "../queries";
import { inviteForm } from "../schema";

function usePermissions() {
  const t = useTranslations("family.permissions");
  return FAMILY_PERMISSIONS.map((value) => ({ value, label: t(value) }));
}

/** Who is planning this event. The host changes and removes; everyone else reads names, and may leave. */
export function MemberList({ eventId, host, members, isHost }: { eventId: string; host: string; members: MemberRow[]; isHost: boolean }) {
  const t = useTranslations("family");
  const run = useListAction();
  const router = useRouter();
  const permissions = usePermissions();
  return (
    <div className="flex flex-col gap-3">
      <ul className="divide-y divide-line border-y border-line">
        <li className="py-3">
          <p className="font-medium wrap-anywhere text-forest">{isHost ? `${host} (${t("you")})` : host}</p>
          <p className="text-small text-charcoal-muted">{t("host")}</p>
        </li>
        {members.map((m) => {
          const name = m.name || m.email || "";
          return (
            <li key={m.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-medium wrap-anywhere text-forest">{m.me ? `${name} (${t("you")})` : name}</p>
                {m.name && m.email ? <p className="text-small wrap-anywhere text-charcoal-muted">{m.email}</p> : null}
                {m.status === "invited" ? (
                  <StatusPill tone={m.expired ? "neutral" : "pending"} className="mt-1">
                    {m.expired ? t("invite.expired") : t("invite.waiting")}
                  </StatusPill>
                ) : isHost ? null : (
                  <p className="text-small text-charcoal-muted">{t(`permissions.${m.permission}`)}</p>
                )}
              </div>
              {isHost ? (
                <div className="flex items-center gap-2">
                  <Field label={<span className="sr-only">{t("change", { name })}</span>} className="w-52">
                    <ChoiceSelect<FamilyPermission>
                      value={m.permission}
                      onValueChange={(permission) => void run(setPermissionAction({ eventId, id: m.id, permission }), t("overview.saved")).catch(() => undefined)}
                      options={permissions}
                    />
                  </Field>
                  <ConfirmDialog
                    title={t("removeTitle", { name })}
                    description={t("removeBody")}
                    confirmLabel={t("remove")}
                    destructive
                    trigger={
                      <Button variant="quiet" size="sm" className="px-2.5 text-danger" aria-label={`${t("remove")}: ${name}`}>
                        {t("remove")}
                      </Button>
                    }
                    onConfirm={() => run(removeMemberAction({ eventId, id: m.id }), t("memberRemoved"))}
                  />
                </div>
              ) : m.me ? (
                <ConfirmDialog
                  title={t("leaveTitle")}
                  description={t("leaveBody")}
                  confirmLabel={t("leave")}
                  destructive
                  trigger={
                    <Button variant="quiet" size="sm" className="self-start px-2.5 text-danger">
                      {t("leave")}
                    </Button>
                  }
                  onConfirm={async () => {
                    await run(leaveEventAction(eventId), t("youLeft"));
                    router.replace("/account/events");
                  }}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
      {isHost && members.length === 0 ? <p className="text-charcoal-muted">{t("none")}</p> : null}
    </div>
  );
}

export function InviteForm({ eventId }: { eventId: string }) {
  const t = useTranslations("family.invite");
  const all = useTranslations("family");
  const permissions = usePermissions();
  const [url, setUrl] = React.useState<string | null>(null);
  const { form, submit, errorFor, formError, busy } = useActionForm({
    schema: inviteForm,
    defaultValues: { eventId, email: "", permission: "comment" as FamilyPermission },
    action: inviteMemberAction,
    onSuccess: (data) => {
      setUrl(data.url);
      form.reset();
    },
  });
  const permission = form.watch("permission");
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        setUrl(null);
        void submit(event);
      }}
    >
      <Field label={t("email")} help={t("emailHelp")} error={errorFor("email")}>
        <Input type="email" autoComplete="off" {...form.register("email")} />
      </Field>
      <Field label={t("permission")} help={all(`permissionHelp.${permission}`)} error={errorFor("permission")}>
        <ChoiceSelect<FamilyPermission> value={permission} onValueChange={(v) => form.setValue("permission", v)} options={permissions} />
      </Field>
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" loading={busy} className="self-start">
        {t("send")}
      </Button>
      {url ? (
        <div className="flex flex-col gap-3">
          <FormMessage tone="success">{t("sent")}</FormMessage>
          <CopyLink url={url} label={t("link")} copied={t("copied")} message={t("message", { url })} />
        </div>
      ) : null}
    </form>
  );
}

/** A switch that shows the state the server has, and changes only after the server agreed. */
function SharedSwitch({ label, checked, save }: { label: string; checked: boolean; save: (next: boolean) => Promise<unknown> }) {
  const id = React.useId();
  const [busy, start] = React.useTransition();
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <label htmlFor={id} className="wrap-anywhere">
        {label}
      </label>
      <Switch id={id} checked={checked} disabled={busy} onCheckedChange={(next) => start(async () => void (await save(next).catch(() => undefined)))} />
    </div>
  );
}

export function BudgetSwitch({ eventId, shared }: { eventId: string; shared: boolean }) {
  const t = useTranslations("family");
  const run = useListAction();
  return <SharedSwitch label={t("budget.label")} checked={shared} save={(next) => run(shareBudgetAction(eventId, next), t("overview.saved"))} />;
}

export function MenuSwitches({ eventId, menus }: { eventId: string; menus: { id: string; name: string; shared: boolean }[] }) {
  const t = useTranslations("family");
  const run = useListAction();
  return (
    <ul className="divide-y divide-line border-y border-line">
      {menus.map((m) => (
        <li key={m.id}>
          <SharedSwitch
            label={t("menus.show", { name: m.name || t("menus.unnamed") })}
            checked={m.shared}
            save={(shared) => run(shareMenuWithFamilyAction({ eventId, menuId: m.id, shared }), t("overview.saved"))}
          />
        </li>
      ))}
    </ul>
  );
}

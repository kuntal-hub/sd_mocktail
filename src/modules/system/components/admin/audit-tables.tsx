import Link from "next/link";
import { StatusPill, type StatusTone } from "@/components/ui/badge";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { EmptyState } from "@/components/ui/states";
import { formatDateTime } from "@/core/dates";
import type { AuditItem } from "../../queries";
import { plainWords } from "../../readable";

const ROLE: Record<AuditItem["role"], string> = { customer: "Customer", vendor: "Vendor", owner: "Owner", system: "System" };

const SIGN_INS: Record<string, { label: string; tone: StatusTone }> = {
  sign_in: { label: "Signed in", tone: "success" },
  "sign_in.code": { label: "Signed in with an emailed code", tone: "success" },
  "sign_in.recovery_code": { label: "Signed in with a recovery code", tone: "warning" },
  "sign_in.second_step": { label: "Right password, app code asked", tone: "neutral" },
  "sign_in.failed": { label: "Wrong password", tone: "danger" },
  "password.changed": { label: "Password changed", tone: "neutral" },
  "password.reset": { label: "Password reset by email", tone: "warning" },
  "account.registered": { label: "Registered", tone: "neutral" },
  "owner.created": { label: "Owner account created", tone: "neutral" },
  "owner.reset": { label: "Owner access reset in the terminal", tone: "warning" },
  "two_factor.on": { label: "Two-step sign-in switched on", tone: "success" },
  "two_factor.off": { label: "Two-step sign-in switched off", tone: "warning" },
  "two_factor.new_codes": { label: "New recovery codes made", tone: "neutral" },
};

const who = (r: AuditItem) => (
  <span className="inline-flex flex-col items-end md:items-start">
    <span className="wrap-anywhere">{r.who}</span>
    {r.role === "system" ? null : <span className="text-small text-charcoal-muted">{ROLE[r.role]}</span>}
  </span>
);

export function SignInTable({ items }: { items: AuditItem[] }) {
  return (
    <ResponsiveTable
      caption="Sign-ins, newest first"
      rows={items}
      rowKey={(r) => r.id}
      empty={<EmptyState title="No sign-ins here" />}
      columns={[
        {
          key: "what",
          header: "What happened",
          primary: true,
          cell: (r) => {
            const known = SIGN_INS[r.action];
            return <StatusPill tone={known?.tone ?? "neutral"}>{known?.label ?? plainWords(r.action)}</StatusPill>;
          },
        },
        { key: "who", header: "Who", cell: who },
        { key: "device", header: "Device", cell: (r) => r.device },
        { key: "at", header: "Time", cell: (r) => formatDateTime(r.at, "en") },
      ]}
    />
  );
}

const PEOPLE_PAGES: Record<string, string> = { customer: "/admin/customers", vendor: "/admin/vendors" };

export function ChangeTable({ items }: { items: AuditItem[] }) {
  return (
    <ResponsiveTable
      caption="Changes, newest first"
      rows={items}
      rowKey={(r) => r.id}
      empty={<EmptyState title="No changes here yet" />}
      columns={[
        {
          key: "what",
          header: "What changed",
          primary: true,
          cell: (r) => {
            const page = PEOPLE_PAGES[r.entity];
            return page && r.entityId ? (
              <Link
                href={`${page}/${r.entityId}`}
                className="inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4"
              >
                {plainWords(r.action)}
              </Link>
            ) : (
              <span className="font-medium">{plainWords(r.action)}</span>
            );
          },
        },
        {
          key: "values",
          header: "Before and after",
          cell: (r) =>
            r.changes.length === 0 ? (
              <span className="text-charcoal-muted">No values are kept</span>
            ) : (
              <ul className="flex flex-col gap-1 text-start">
                {r.changes.map((c) => (
                  <li key={c.field} className="wrap-anywhere">
                    <span className="text-charcoal-muted">{c.field}:</span> {c.from} → {c.to}
                  </li>
                ))}
              </ul>
            ),
        },
        { key: "who", header: "Who", cell: who },
        { key: "at", header: "Time", cell: (r) => formatDateTime(r.at, "en") },
      ]}
    />
  );
}

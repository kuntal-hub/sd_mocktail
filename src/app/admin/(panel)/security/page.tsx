import type { Metadata } from "next";
import Link from "next/link";
import { ViewTabs } from "@/components/admin/view-tabs";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { countRecoveryCodes } from "@/lib/auth/flows";
import type { OwnerActor } from "@/lib/auth/guards";
import { ownerPage } from "@/lib/auth/page-guards";
import { pageNumber } from "@/lib/page-number";
import { ChangeTable, SignInTable } from "@/modules/system/components/admin/audit-tables";
import { type AuditView, CHANGE_VIEWS, type ChangeView, listAudit } from "@/modules/system/queries";
import { AccountSecurity } from "@/modules/users/components/account-security";
import { DeviceList } from "@/modules/users/components/admin/device-list";
import { RoleTable } from "@/modules/users/components/admin/role-table";
import { TwoStep } from "@/modules/users/components/admin/two-step";
import { listSessions } from "@/modules/users/queries";

export const metadata: Metadata = { title: "Security & Permissions" };
export const instant = false;

const PATH = "/admin/security";
const VIEWS = [
  { key: "access", label: "Your sign-in", href: PATH },
  { key: "sign-ins", label: "Sign-in history", href: `${PATH}?view=sign-ins` },
  { key: "changes", label: "Change log", href: `${PATH}?view=changes` },
  { key: "roles", label: "Who can do what", href: `${PATH}?view=roles` },
];
const KINDS: Record<ChangeView, string> = {
  all: "Everything",
  settings: "Settings",
  people: "Customers and vendors",
  money: "Prices and money",
  content: "Content and downloads",
};

export default async function SecurityPage({ searchParams }: PageProps<"/admin/security">) {
  const owner = await ownerPage();
  const query = await searchParams;
  const view = VIEWS.find((v) => v.key === query.view)?.key ?? "access";
  const kind = CHANGE_VIEWS.find((k) => k === query.kind) ?? "all";
  const page = pageNumber(query.page);
  return (
    <>
      <PageHeader title="Security & Permissions" description="Your sign-in, who signed in, and what was changed." />
      <ViewTabs label="Security pages" current={view} tabs={VIEWS} />
      {view === "access" ? <Access owner={owner} /> : null}
      {view === "sign-ins" ? (
        <>
          <p className="mb-6 max-w-measure text-charcoal-muted">
            Customers, vendors and you. Kept for one year. An attempt with an email that has no account is not listed.
          </p>
          <Log owner={owner} view="sign-ins" page={page} path={`${PATH}?view=sign-ins`} />
        </>
      ) : null}
      {view === "changes" ? (
        <>
          <ViewTabs
            label="Kinds of change"
            current={kind}
            tabs={CHANGE_VIEWS.map((k) => ({ key: k, label: KINDS[k], href: `${PATH}?view=changes&kind=${k}` }))}
          />
          <Log owner={owner} view={kind} page={page} path={`${PATH}?view=changes&kind=${kind}`} />
        </>
      ) : null}
      {view === "roles" ? (
        <div className="max-w-3xl">
          <p className="mb-6 max-w-measure text-charcoal-muted">
            These rules are built in and cannot be changed here. The server checks them every time.
          </p>
          <RoleTable />
        </div>
      ) : null}
    </>
  );
}

async function Access({ owner }: { owner: OwnerActor }) {
  const [devices, codesLeft] = await Promise.all([
    listSessions(owner.userId, owner.sessionId),
    owner.twoFactorEnabled ? countRecoveryCodes(owner.userId) : 0,
  ]);
  return (
    <>
      <PanelSection
        title="Two-step sign-in"
        description="After your password, a code from your phone is asked. Someone who learns your password still cannot get in."
      >
        <TwoStep enabled={owner.twoFactorEnabled} codesLeft={codesLeft} />
      </PanelSection>
      <PanelSection title="Signed-in devices" description="Sign out anything you do not recognise, then change your password.">
        <DeviceList devices={devices} />
      </PanelSection>
      <PanelSection title="Password">
        <AccountSecurity owner />
      </PanelSection>
    </>
  );
}

async function Log({ owner, view, page, path }: { owner: OwnerActor; view: AuditView; page: number; path: string }) {
  const { items, totalPages } = await listAudit(owner, { view, page });
  return (
    <>
      {view === "sign-ins" ? <SignInTable items={items} /> : <ChangeTable items={items} />}
      <Pagination className="mt-6" page={page} totalPages={totalPages} hrefFor={(p) => `${path}&page=${p}`} linkAs={Link} />
    </>
  );
}

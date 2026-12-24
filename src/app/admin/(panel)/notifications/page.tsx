import type { Metadata } from "next";
import Link from "next/link";
import { ViewTabs } from "@/components/admin/view-tabs";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/states";
import { ownerPage } from "@/lib/auth/page-guards";
import type { OwnerActor } from "@/lib/auth/guards";
import { getEmailProvider } from "@/lib/email";
import { EmailLogTable } from "@/modules/notifications/components/admin/email-log";
import { TemplateEditor } from "@/modules/notifications/components/admin/template-editor";
import { NotificationList } from "@/modules/notifications/components/notification-list";
import { pageNumber } from "@/modules/notifications/components/notifications-page";
import { listEmails, listNotifications, listTemplates } from "@/modules/notifications/queries";

export const metadata: Metadata = { title: "Notifications" };
export const instant = false;

const PATH = "/admin/notifications";
const TABS = [
  { key: "inbox", label: "Inbox", href: PATH },
  { key: "wording", label: "Messages and wording", href: `${PATH}?view=wording` },
  { key: "emails", label: "Email log", href: `${PATH}?view=emails` },
];

/** The owner's inbox, the wording of every notification, and the log of emails (ADM-03, §17). */
export default async function AdminNotificationsPage({ searchParams }: PageProps<"/admin/notifications">) {
  const owner = await ownerPage();
  const query = await searchParams;
  const view = TABS.find((t) => t.key === query.view)?.key ?? "inbox";
  const page = pageNumber(query.page);
  return (
    <>
      <PageHeader title="Notifications" description="What needs your attention, and what the app sends to people." />
      <ViewTabs label="Notification views" current={view} tabs={TABS} />
      {view === "wording" ? <TemplateEditor rows={await listTemplates(owner)} /> : null}
      {view === "emails" ? <Emails owner={owner} page={page} onlyFailed={query.status === "failed"} /> : null}
      {view === "inbox" ? <Inbox owner={owner} page={page} /> : null}
    </>
  );
}

async function Inbox({ owner, page }: { owner: OwnerActor; page: number }) {
  // The owner panel is in English whatever language the owner's own emails use (D-046).
  const { items, totalPages, unread } = await listNotifications({ ...owner, locale: "en" }, page);
  return (
    <div className="flex flex-col gap-6">
      <NotificationList items={items} unread={unread} base="" />
      <Pagination page={page} totalPages={totalPages} hrefFor={(p) => `${PATH}?page=${p}`} linkAs={Link} />
    </div>
  );
}

async function Emails({ owner, page, onlyFailed }: { owner: OwnerActor; page: number; onlyFailed: boolean }) {
  const { items, totalPages } = await listEmails(owner, page, onlyFailed);
  const base = `${PATH}?view=emails${onlyFailed ? "&status=failed" : ""}`;
  return (
    <div className="flex flex-col gap-6">
      {getEmailProvider().name === "console" ? (
        <p className="rounded-crisp bg-warning-bg px-4 py-3 text-warning">
          No mail account is set up yet, so emails are only written to the server log. Nobody receives them. Add the SMTP
          values to the .env file to send real emails.
        </p>
      ) : null}
      <Link
        href={onlyFailed ? `${PATH}?view=emails` : `${PATH}?view=emails&status=failed`}
        className="inline-flex min-h-11 items-center self-start font-medium text-forest underline underline-offset-4"
      >
        {onlyFailed ? "Show all emails" : "Show only failed emails"}
      </Link>
      {items.length === 0 ? (
        <EmptyState title={onlyFailed ? "No failed emails" : "No emails yet"} />
      ) : (
        <EmailLogTable items={items} />
      )}
      <Pagination page={page} totalPages={totalPages} hrefFor={(p) => `${base}&page=${p}`} linkAs={Link} />
    </div>
  );
}

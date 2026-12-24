import { AdminShell } from "@/components/admin/admin-shell";
import { ownerPage } from "@/lib/auth/page-guards";
import { NotificationBell } from "@/modules/notifications/components/bell";
import { unreadCount } from "@/modules/notifications/queries";

/** Waits for the session check instead of showing a half-empty panel first (D-094). */
export const instant = false;

export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const owner = await ownerPage();
  const unread = await unreadCount(owner);
  return (
    <AdminShell ownerName={owner.name} actions={<NotificationBell initial={unread} href="/admin/notifications" />}>
      {children}
    </AdminShell>
  );
}

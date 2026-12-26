import { SearchIcon } from "lucide-react";
import Link from "next/link";
import { AdminShell } from "@/components/admin/admin-shell";
import { ownerPage } from "@/lib/auth/page-guards";
import { getBrand } from "@/modules/business/queries";
import { NotificationBell } from "@/modules/notifications/components/bell";
import { unreadCount } from "@/modules/notifications/queries";

/** Waits for the session check instead of showing a half-empty panel first (D-094). */
export const instant = false;
/** Nothing is fetched ahead for signed-in pages: each one asks the database, and every save would fetch them all again (D-127). */
export const prefetch = "force-disabled";

export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const owner = await ownerPage();
  const [unread, brand] = await Promise.all([unreadCount(owner), getBrand(owner)]);
  return (
    <AdminShell
      ownerName={owner.name}
      logo={brand.logo}
      actions={
        <>
          <Link href="/admin/search" prefetch={false} aria-label="Search" className="inline-flex size-11 shrink-0 items-center justify-center rounded-pill">
            <SearchIcon className="size-5.5" aria-hidden="true" />
          </Link>
          <NotificationBell initial={unread} href="/admin/notifications" />
        </>
      }
    >
      {children}
    </AdminShell>
  );
}

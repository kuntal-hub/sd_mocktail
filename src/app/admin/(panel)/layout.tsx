import { AdminShell } from "@/components/admin/admin-shell";
import { ownerPage } from "@/lib/auth/page-guards";

/** Waits for the session check instead of showing a half-empty panel first (D-094). */
export const instant = false;

export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const owner = await ownerPage();
  return <AdminShell ownerName={owner.name}>{children}</AdminShell>;
}

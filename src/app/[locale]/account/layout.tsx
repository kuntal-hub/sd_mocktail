import type { Metadata } from "next";
import { PanelShell } from "@/components/panel/panel-shell";
import { customerPage } from "@/lib/auth/page-guards";

export const metadata: Metadata = { robots: { index: false, follow: false } };
/** Waits for the session check instead of showing a half-empty panel first (D-094). */
export const instant = false;

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  await customerPage();
  return <PanelShell area="account">{children}</PanelShell>;
}

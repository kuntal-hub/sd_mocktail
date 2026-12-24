import type { Metadata } from "next";
import { PanelShell } from "@/components/panel/panel-shell";
import { vendorPage } from "@/lib/auth/page-guards";

export const metadata: Metadata = { robots: { index: false, follow: false } };
/** Waits for the session check instead of showing a half-empty panel first (D-094). */
export const instant = false;

export default async function VendorLayout({ children }: { children: React.ReactNode }) {
  const vendor = await vendorPage({ anyStatus: true });
  return (
    <PanelShell area="vendor" locked={vendor.vendorStatus !== "approved"}>
      {children}
    </PanelShell>
  );
}

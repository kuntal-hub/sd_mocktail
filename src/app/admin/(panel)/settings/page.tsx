import type { Metadata } from "next";
import Link from "next/link";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { BookingSettingsForm } from "@/modules/business/components/admin/booking-settings-form";
import { getBookingSettings } from "@/modules/business/queries";

export const metadata: Metadata = { title: "Settings" };
export const instant = false;

const ELSEWHERE = [
  { href: "/admin/business-profile", label: "Business Profile", text: "Name, logo, contact details and UPI ID" },
  { href: "/admin/notifications?view=wording", label: "Messages and wording", text: "Which messages go out, and what they say" },
];

export default async function SettingsPage() {
  const owner = await ownerPage();
  const settings = await getBookingSettings(owner);
  return (
    <>
      <PageHeader title="Settings" description="Tax, service zones, discounts and AI limits join this page with the parts that use them." />
      <PanelSection title="Bookings" description="Saved now and used as soon as enquiries, quotations and bookings are built.">
        <BookingSettingsForm settings={settings} />
      </PanelSection>
      <PanelSection title="Set on other pages">
        <ul className="divide-y divide-line rounded-panel border border-line bg-white">
          {ELSEWHERE.map((e) => (
            <li key={e.href} className="p-4">
              <Link href={e.href} className="inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4">
                {e.label}
              </Link>
              <p className="text-charcoal-muted">{e.text}</p>
            </li>
          ))}
        </ul>
      </PanelSection>
    </>
  );
}

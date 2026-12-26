import type { Metadata } from "next";
import Link from "next/link";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { toLocalDate } from "@/core/dates";
import { hasAssistant } from "@/lib/ai";
import { ownerPage } from "@/lib/auth/page-guards";
import { listBlockedDays } from "@/modules/bookings/availability";
import { BlockedDays } from "@/modules/bookings/components/admin/blocked-days";
import { BookingSettingsForm } from "@/modules/business/components/admin/booking-settings-form";
import { getBookingSettings } from "@/modules/business/queries";

export const metadata: Metadata = { title: "Settings" };
export const instant = false;

const ELSEWHERE = [
  { href: "/admin/business-profile", label: "Business Profile", text: "Name, logo, contact details and UPI ID" },
  { href: "/admin/notifications?view=wording", label: "Messages and wording", text: "Which messages go out, and what they say" },
  { href: "/admin/pricing?view=zones", label: "Areas and transport", text: "Where you work, and what transport costs" },
  { href: "/admin/pricing?view=discounts", label: "Discounts", text: "Offers that are given automatically" },
  { href: "/admin/pricing?view=tax", label: "Tax", text: "Whether tax is charged, and at which rate" },
  { href: "/admin/settings/timeline", label: "Planning timeline", text: "The steps customers see on the way to their event" },
  { href: "/admin/settings/translations", label: "Missing Bengali", text: "Your texts that have no Bengali version yet" },
];

export default async function SettingsPage() {
  const owner = await ownerPage();
  const [settings, closed] = await Promise.all([getBookingSettings(owner), listBlockedDays(owner)]);
  return (
    <>
      <PageHeader title="Settings" description="How bookings work, and where to find everything else you can set." />
      <PanelSection title="Bookings" description="What new quotations and bookings start from. What is already agreed never changes.">
        <BookingSettingsForm settings={settings} assistant={hasAssistant()} />
      </PanelSection>
      <PanelSection title="Closed days" description="Days on which you take no more events. Customers read “Please check with us for this date” and can still ask.">
        <BlockedDays days={closed} today={toLocalDate()} />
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

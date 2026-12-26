import type { Metadata } from "next";
import Link from "next/link";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { toLocalDate } from "@/core/dates";
import { ownerPage } from "@/lib/auth/page-guards";
import { BookingTabs } from "@/modules/bookings/components/admin/booking-tabs";
import { TastingCard } from "@/modules/tastings/components/admin/tasting-card";
import { listTastings, type TastingRow } from "@/modules/tastings/queries";

export const metadata: Metadata = { title: "Food tastings" };
export const instant = false;

/** Customers who would like to try the food (§14.9). It sits with the bookings (D-043). */
export default async function TastingsPage() {
  const { open, past } = await listTastings(await ownerPage());
  const today = toLocalDate();
  const waiting = open.filter((x) => x.status === "requested");
  const planned = open.filter((x) => x.status !== "requested");
  const list = (rows: TastingRow[]) => (
    <ul className="flex flex-col gap-4">
      {rows.map((x) => (
        <TastingCard key={`${x.id}${x.version}`} item={x} today={today} />
      ))}
    </ul>
  );
  return (
    <>
      <PageHeader title="Food tastings" description="Customers ask for a day to try the food. You agree, propose another time, or decline." />
      <BookingTabs current="tastings" />
      <p className="mb-6">
        The usual charge, and whether it comes off the final bill, is in{" "}
        <Link href="/admin/settings" className="text-forest underline underline-offset-4">
          Settings
        </Link>
        .
      </p>
      {open.length + past.length === 0 ? <EmptyState title="No tastings yet" description="A customer asks for one from their booking page. You get a message, and it appears here." /> : null}
      {waiting.length > 0 ? <PanelSection title="Waiting for your answer">{list(waiting)}</PanelSection> : null}
      {planned.length > 0 ? <PanelSection title="Planned">{list(planned)}</PanelSection> : null}
      {past.length > 0 ? <PanelSection title="Over" description="The latest thirty.">{list(past)}</PanelSection> : null}
    </>
  );
}

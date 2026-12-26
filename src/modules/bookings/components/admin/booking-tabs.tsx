import { ViewTabs } from "@/components/admin/view-tabs";
import type { CaseView } from "../../queries";

const LABELS: Record<CaseView, string> = {
  upcoming: "Upcoming",
  week: "Next 7 days",
  advance: "Waiting for advance",
  open: "Being quoted",
  completed: "Completed",
  closed: "Cancelled",
  booked: "All with a price",
  all: "All",
};
export const viewLabel = (view: CaseView): string => LABELS[view];

/** The lists of bookings, and the food tastings beside them (D-043). */
export function BookingTabs({ current, q = "" }: { current: CaseView | "tastings"; q?: string }) {
  const search = q ? `&q=${encodeURIComponent(q)}` : "";
  const views = (Object.keys(LABELS) as CaseView[]).map((v) => ({ key: v as string, label: LABELS[v], href: `/admin/bookings?view=${v}${search}` }));
  return <ViewTabs label="Booking lists" current={current} tabs={[...views, { key: "tastings", label: "Food tastings", href: "/admin/bookings/tastings" }]} />;
}

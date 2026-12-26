import type { Metadata } from "next";
import { BackLink } from "@/components/admin/back-link";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { TimelineForm } from "@/modules/tasks/components/admin/timeline-form";
import { getTimelineSettings } from "@/modules/tasks/queries";

export const metadata: Metadata = { title: "Planning timeline" };
export const instant = false;

export default async function TimelineSettingsPage() {
  const settings = await getTimelineSettings(await ownerPage());
  return (
    <>
      <BackLink href="/admin/settings">Settings</BackLink>
      <PageHeader title="Planning timeline" description="The steps your customers see under “To do”, counted back from the day of their event." />
      <PanelSection title="Steps" description="A change counts for all events that are not over yet. The last payment follows “Days before the event by which the rest must be paid” once a price is accepted.">
        <TimelineForm settings={settings} />
      </PanelSection>
    </>
  );
}

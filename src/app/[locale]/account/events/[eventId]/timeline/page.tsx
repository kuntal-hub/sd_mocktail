import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PanelSection } from "@/components/panel/section";
import { allows } from "@/core/family";
import { EventHeader } from "@/modules/family/components/event-header";
import { eventPage } from "@/modules/family/open-page";
import { TaskDialog, TaskList } from "@/modules/tasks/components/task-list";
import { getTimeline } from "@/modules/tasks/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("family.tabs");
  return { title: t("plan") };
}

/** What is to be done until the day of the event (§14.7). */
export default async function TimelinePage({ params }: PageProps<"/[locale]/account/events/[eventId]/timeline">) {
  const { eventId } = await params;
  const opened = await eventPage(eventId);
  const { person, facts, level } = opened;
  const [t, { tasks, people }] = await Promise.all([getTranslations("family.timeline"), getTimeline(person, opened)]);
  const closed = facts.stage === "over" || facts.stage === "cancelled";
  const canEdit = !closed && allows(level, "edit");
  return (
    <>
      <EventHeader person={person} opened={opened} />
      <PanelSection title={t("title")} description={closed ? t("closed") : facts.eventDate ? t("lead") : t("noDate")}>
        <div className="flex flex-col items-start gap-8">
          {canEdit ? <TaskDialog eventId={facts.id} people={people} /> : null}
          <div className="w-full">
            <TaskList eventId={facts.id} tasks={tasks} people={people} canEdit={canEdit} />
          </div>
        </div>
      </PanelSection>
    </>
  );
}

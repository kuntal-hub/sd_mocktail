import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PanelSection } from "@/components/panel/section";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/core/dates";
import { allows } from "@/core/family";
import { Link } from "@/lib/i18n/navigation";
import { findPersonName } from "@/modules/customers/queries";
import { EventHeader } from "@/modules/family/components/event-header";
import { BudgetSwitch, InviteForm, MemberList, MenuSwitches } from "@/modules/family/components/family-members";
import { CommentForm, RemarkList, SuggestDishForm } from "@/modules/family/components/remarks";
import { eventPage } from "@/modules/family/open-page";
import { listActivity, listFamilyMenus, listMembers, listRemarks } from "@/modules/family/queries";
import { listPublicDishes } from "@/modules/food/queries";
import { SharedMenu } from "@/modules/menus/components/shared-menu";
import { listSavedMenus } from "@/modules/menus/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("family");
  return { title: t("title") };
}

/** Planning together (§14.11): who takes part, what they say, and what happened. */
export default async function FamilyPage({ params }: PageProps<"/[locale]/account/events/[eventId]/family">) {
  const { eventId } = await params;
  const opened = await eventPage(eventId);
  const { person, facts, level, event } = opened;
  const isHost = level === "host";
  const canComment = allows(level, "comment");
  const [t, current, host, members, remarks, activity, shown, mine, food] = await Promise.all([
    getTranslations("family"),
    getLocale(),
    findPersonName(person, event.customerId),
    listMembers(person, opened),
    listRemarks(person, event),
    listActivity(person, event),
    listFamilyMenus(person, event),
    isHost ? listSavedMenus(person) : [],
    canComment ? listPublicDishes(person) : null,
  ]);
  const locale = current === "bn" ? "bn" : "en";
  const shared = new Set(shown.map((m) => m.id));
  return (
    <>
      <EventHeader person={person} opened={opened} />
      <p className="mb-8 max-w-measure">{isHost ? t("lead") : t("leadMember", { name: host })}</p>

      <PanelSection title={t("members")}>
        <MemberList eventId={facts.id} host={host} members={members} isHost={isHost} />
      </PanelSection>

      {isHost ? (
        <PanelSection title={t("invite.title")}>
          <InviteForm eventId={facts.id} />
        </PanelSection>
      ) : null}

      <PanelSection title={t("comments.title")}>
        <div className="flex flex-col gap-6">
          {canComment ? <CommentForm eventId={facts.id} /> : null}
          <RemarkList eventId={facts.id} remarks={remarks} canAnswer={allows(level, "edit")} isHost={isHost} />
        </div>
      </PanelSection>

      {food && food.dishes.length > 0 ? (
        <PanelSection title={t("suggestions.title")}>
          <SuggestDishForm eventId={facts.id} dishes={food.dishes.map(({ id, name }) => ({ id, name }))} />
        </PanelSection>
      ) : null}

      {isHost ? (
        <PanelSection title={t("menus.title")} description={t("menus.lead")}>
          {mine.length > 0 ? (
            <MenuSwitches eventId={facts.id} menus={mine.map(({ id, name }) => ({ id, name, shared: shared.has(id) }))} />
          ) : (
            <div className="flex flex-col items-start gap-3">
              <p>{t("menus.none")}</p>
              <Button asChild variant="secondary">
                <Link href="/build/menu">{t("menus.make")}</Link>
              </Button>
            </div>
          )}
        </PanelSection>
      ) : shown.length > 0 ? (
        <PanelSection title={t("menus.title")}>
          <div className="flex flex-col gap-6">
            {shown.map(({ id, menu }) => (
              <SharedMenu key={id} menu={menu} />
            ))}
          </div>
        </PanelSection>
      ) : null}

      {isHost ? (
        <PanelSection title={t("budget.title")} description={t("budget.body")}>
          <BudgetSwitch eventId={facts.id} shared={event.sharedBudget} />
        </PanelSection>
      ) : null}

      <PanelSection title={t("activity.title")}>
        {activity.length > 0 ? (
          <ol className="flex flex-col gap-3">
            {activity.map((a) => (
              <li key={a.id}>
                <p className="wrap-anywhere">{t(`activity.${a.kind}`, { who: a.who, about: a.about })}</p>
                <p className="text-small text-charcoal-muted">{formatDateTime(new Date(a.at), locale)}</p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-charcoal-muted">{t("activity.none")}</p>
        )}
      </PanelSection>
    </>
  );
}

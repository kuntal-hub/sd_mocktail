"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { ChoiceSelect } from "@/components/forms/choice-select";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FilterBar, SearchInput } from "@/components/ui/search-input";
import { EmptyState } from "@/components/ui/states";
import { type EventStage, guestTotals } from "@/core/guests";
import type { QrPicture } from "@/lib/qr";
import type { GuestRow } from "../queries";
import { AddGuests, SaveGuestFile } from "./add-guests";
import { ConfirmedCount } from "./confirmed-count";
import { GuestItem } from "./guest-item";
import { InvitationLink } from "./invitation-link";

const PAGE = 50;
const ANSWERS = ["coming", "declined", "waiting"] as const;
type Answer = (typeof ANSWERS)[number];
const answerOf = (g: GuestRow): Answer => (!g.reply ? "waiting" : g.reply.attending ? "coming" : "declined");

export interface GuestScreenProps {
  eventId: string;
  /** how the event is called in a message */
  eventName: string;
  guests: GuestRow[];
  /** guests the food is planned for; 0 = not given yet */
  booked: number;
  stage: EventStage;
  canEdit: boolean;
  isHost: boolean;
  /** true on the day itself, when people arrive */
  today: boolean;
  invitation: { url: string; qr: QrPicture } | null;
}

/** The guest list of an event: the numbers, the links, and every name (§14.6). */
export function GuestScreen({ eventId, eventName, guests, booked, stage, canEdit, isHost, today, invitation }: GuestScreenProps) {
  const t = useTranslations("guests");
  const [search, setSearch] = React.useState("");
  const [group, setGroup] = React.useState("all");
  const [answer, setAnswer] = React.useState<Answer | "all">("all");
  const [shown, setShown] = React.useState(PAGE);
  const totals = guestTotals(guests);
  const groups = [...new Set(guests.map((g) => g.group).filter(Boolean))];
  const wanted = search.trim().toLowerCase();
  const found = guests.filter(
    (g) =>
      (group === "all" || g.group === (group === "none" ? "" : group.slice(2))) &&
      (answer === "all" || answerOf(g) === answer) &&
      (!wanted || g.name.toLowerCase().includes(wanted) || g.phone.includes(wanted.replace(/\s/g, ""))),
  );
  const figures = [
    { label: t("totals.invited"), value: totals.invited },
    { label: t("totals.confirmed"), value: totals.confirmed },
    { label: t("totals.declined"), value: totals.declined },
    { label: t("totals.waiting"), value: totals.waiting },
    ...(today || totals.checkedIn > 0 ? [{ label: t("totals.checkedIn"), value: totals.checkedIn }] : []),
  ];
  return (
    <div className="flex flex-col gap-8">
      {guests.length > 0 ? (
        <section aria-label={t("totals.label")} className="flex flex-col gap-4">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line py-5 sm:grid-cols-3 lg:grid-cols-5">
            {figures.map((f) => (
              <div key={f.label}>
                <dt className="text-small text-charcoal-muted">{f.label}</dt>
                <dd className="font-display text-h2 text-forest tabular-nums">{f.value}</dd>
              </div>
            ))}
          </dl>
          {totals.confirmed > 0 ? <p>{t("totals.food", totals.food)}</p> : null}
        </section>
      ) : null}
      {totals.confirmed > 0 ? <ConfirmedCount eventId={eventId} stage={stage} confirmed={totals.confirmed} booked={booked} waiting={totals.waiting} isHost={isHost} /> : null}

      {guests.length === 0 ? <EmptyState title={t("emptyTitle")} description={canEdit ? t("emptyBody") : undefined} /> : null}
      {canEdit ? <AddGuests eventId={eventId} groups={groups} /> : null}

      {guests.length > 0 ? (
        <section className="flex flex-col gap-4">
          <FilterBar>
            <SearchInput value={search} onValueChange={setSearch} placeholder={t("filter.search")} />
            {groups.length > 0 ? (
              <Field label={t("filter.group")}>
                <ChoiceSelect
                  value={group}
                  onValueChange={setGroup}
                  options={[
                    { value: "all", label: t("filter.allGroups") },
                    ...groups.map((g) => ({ value: `g:${g}`, label: g })),
                    { value: "none", label: t("filter.noGroup") },
                  ]}
                />
              </Field>
            ) : null}
            <Field label={t("filter.status")}>
              <ChoiceSelect<Answer | "all">
                value={answer}
                onValueChange={setAnswer}
                options={[{ value: "all", label: t("filter.all") }, ...ANSWERS.map((a) => ({ value: a, label: t(`filter.${a}`) }))]}
              />
            </Field>
          </FilterBar>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p role="status" className="text-charcoal-muted">
              {found.length > 0 ? t("totals.names", { count: found.length }) : t("filter.none")}
            </p>
            <SaveGuestFile guests={guests} />
          </div>
          {found.length > 0 ? (
            <ul className="divide-y divide-line border-y border-line">
              {found.slice(0, shown).map((g) => (
                <GuestItem key={g.id} eventId={eventId} eventName={eventName} guest={g} canEdit={canEdit} today={today} groups={groups} />
              ))}
            </ul>
          ) : null}
          {found.length > shown ? (
            <Button variant="secondary" className="self-center" onClick={() => setShown(shown + PAGE)}>
              {t("filter.showMore")}
            </Button>
          ) : null}
        </section>
      ) : null}
      {canEdit ? <InvitationLink eventId={eventId} canMakeCard={isHost} link={invitation} /> : null}
    </div>
  );
}

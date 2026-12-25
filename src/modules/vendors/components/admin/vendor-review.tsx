"use client";

import { DecisionButton } from "@/components/admin/decision-button";
import { StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/core/dates";
import { formatINR } from "@/core/money";
import { PHOTO_TRANSITIONS, type PhotoStatus, type RateUnit } from "@/core/vendor-work";
import { decidePhotoAction, decideRateAction, decideServicesAction } from "../../actions";
import type { PortfolioPhoto, ServiceRequest, VendorRate } from "../../queries";
import { REVIEW_TONES } from "../vendor-rates";

const STATUS = { pending: "Waiting for you", approved: "Approved", rejected: "Rejected" } as const;
const UNITS: Record<RateUnit, string> = {
  FIXED: "fixed price",
  PER_PERSON: "per person",
  PER_PLATE: "per plate",
  PER_UNIT: "for each piece",
  PER_HOUR: "per hour",
  PER_DAY: "per day",
  PER_TRIP: "per trip",
};
const rateText = (r: { ratePaise: number; unit: RateUnit }) => `${formatINR(r.ratePaise)} ${UNITS[r.unit]}`;
const REASON = "Reason for the vendor";
type Names = Record<string, string>;

/** Ordinary buttons for one row; their names say which row they belong to. */
const trigger = (label: string, about: string) => (
  <Button variant="secondary" size="sm" aria-label={`${label}: ${about}`}>
    {label}
  </Button>
);

/** What this vendor charges us (7.10). The owner approves or rejects; customer prices are never touched. */
export function RateReview({ rates, services }: { rates: VendorRate[]; services: Names }) {
  if (rates.length === 0) return <p className="text-charcoal-muted">No rates yet. The vendor adds them in their panel.</p>;
  return (
    <ul className="divide-y divide-line rounded-panel border border-line bg-white">
      {rates.map((rate) => (
        <li key={rate.id} className="flex flex-col gap-1.5 p-4">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <div className="min-w-0">
              <h3 className="font-medium wrap-anywhere">{rate.title}</h3>
              <p className="text-small text-charcoal-muted">
                {services[rate.serviceKey]}, sent {formatDate(new Date(rate.sentAt), "en")}
              </p>
            </div>
            <StatusPill tone={REVIEW_TONES[rate.status]}>{STATUS[rate.status]}</StatusPill>
          </div>
          <p className="tabular-nums">{rateText(rate)}</p>
          {rate.replaces ? (
            <p className="text-small text-charcoal-muted">
              Replaces “{rate.replaces.title}”, {rateText(rate.replaces)}
            </p>
          ) : null}
          {rate.notes ? <p className="text-small wrap-anywhere whitespace-pre-line text-charcoal-muted">{rate.notes}</p> : null}
          {rate.reason ? <p className="text-small wrap-anywhere">Reason given: {rate.reason}</p> : null}
          {rate.status === "pending" ? (
            <div className="mt-1 flex flex-wrap gap-3">
              <DecisionButton
                label="Approve"
                title={`Approve “${rate.title}”?`}
                description={`${rateText(rate)}. It goes on the vendor's rate card. Your prices for customers do not change.`}
                done="Rate approved."
                trigger={trigger("Approve", rate.title)}
                action={() => decideRateAction({ id: rate.id, to: "approved", reason: "" })}
              />
              <DecisionButton
                label="Reject"
                title={`Reject “${rate.title}”?`}
                description={
                  rate.replaces
                    ? "The vendor sees your reason. The rate approved earlier stays as it is."
                    : "The vendor sees your reason."
                }
                done="Rate rejected."
                destructive
                reasonLabel={REASON}
                trigger={trigger("Reject", rate.title)}
                action={(reason) => decideRateAction({ id: rate.id, to: "rejected", reason })}
              />
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function ServiceReview({ vendorId, request, services }: { vendorId: string; request: ServiceRequest; services: Names }) {
  const wanted = request.serviceKeys.map((k) => services[k]).join(", ");
  const decide = (to: "approved" | "rejected") => (reason: string) =>
    decideServicesAction({ vendorId, requestedAt: request.requestedAt, to, reason });
  return (
    <div className="flex flex-col items-start gap-2 rounded-panel border border-line bg-white p-4">
      <StatusPill tone={REVIEW_TONES[request.status]}>{STATUS[request.status]}</StatusPill>
      <p>They asked for this list of services: {wanted}</p>
      {request.reason ? <p className="text-small wrap-anywhere">Reason given: {request.reason}</p> : null}
      {request.status === "pending" ? (
        <div className="mt-1 flex flex-wrap gap-3">
          <DecisionButton
            label="Approve change"
            title="Change this vendor's services?"
            description={`From now on they offer: ${wanted}.`}
            done="Services changed."
            action={decide("approved")}
          />
          <DecisionButton
            label="Reject change"
            title="Reject this change?"
            description="Their services stay as they are, and they see your reason."
            done="Change rejected."
            destructive
            reasonLabel={REASON}
            action={decide("rejected")}
          />
        </div>
      ) : null}
    </div>
  );
}

const DECIDE: Record<PhotoStatus, { approve: string; reject: string }> = {
  pending: { approve: "Approve", reject: "Reject" },
  approved: { approve: "Approve", reject: "Take down" },
  rejected: { approve: "Approve after all", reject: "Reject" },
};

/** Nobody but the vendor and the owner can open a photo until it is approved (VEN-06). */
export function PortfolioReview({ photos, services }: { photos: PortfolioPhoto[]; services: Names }) {
  if (photos.length === 0) return <p className="text-charcoal-muted">No photos yet. The vendor adds them in their panel.</p>;
  return (
    <ul className="grid gap-x-5 gap-y-8 sm:grid-cols-2">
      {photos.map((photo, i) => {
        const name = photo.captionEn || photo.captionBn || `Photo ${photos.length - i}`;
        const next: readonly PhotoStatus[] = PHOTO_TRANSITIONS[photo.status];
        const words = DECIDE[photo.status];
        const decide = (to: "approved" | "rejected") => (reason: string) =>
          decidePhotoAction({ id: photo.id, from: photo.status, to, reason });
        return (
          <li key={photo.id} className="flex flex-col gap-2">
            <a href={photo.url} target="_blank" rel="noreferrer" aria-label={`Open ${name} (opens in a new tab)`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- private, from our own address */}
              <img src={photo.url} alt={name} loading="lazy" className="aspect-4/3 w-full rounded-panel bg-ivory-deep object-cover" />
            </a>
            <div className="flex flex-col items-start gap-1">
              <h3 className="font-medium wrap-anywhere">{name}</h3>
              {photo.captionEn && photo.captionBn ? <p lang="bn" className="wrap-anywhere">{photo.captionBn}</p> : null}
              <p className="text-small text-charcoal-muted">
                {services[photo.serviceKey]}, sent {formatDate(new Date(photo.sentAt), "en")}
              </p>
              <StatusPill tone={REVIEW_TONES[photo.status]}>{STATUS[photo.status]}</StatusPill>
              {photo.reason ? <p className="text-small wrap-anywhere">Reason given: {photo.reason}</p> : null}
              <div className="mt-1 flex flex-wrap gap-3">
                {next.includes("approved") ? (
                  <DecisionButton
                    label={words.approve}
                    title="Approve this photo?"
                    description="It may be shown to customers. Check that it is the vendor's own work and that nobody is shown who should not be."
                    done="Photo approved."
                    trigger={trigger(words.approve, name)}
                    action={decide("approved")}
                  />
                ) : null}
                {next.includes("rejected") ? (
                  <DecisionButton
                    label={words.reject}
                    title={photo.status === "approved" ? "Take this photo down?" : "Reject this photo?"}
                    description="Customers cannot see it. The vendor sees your reason."
                    done={photo.status === "approved" ? "Photo taken down." : "Photo rejected."}
                    destructive
                    reasonLabel={REASON}
                    trigger={trigger(words.reject, name)}
                    action={decide("rejected")}
                  />
                ) : null}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

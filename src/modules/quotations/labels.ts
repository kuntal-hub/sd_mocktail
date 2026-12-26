import type { RevisionKind, RevisionStatus } from "./document";

/** For the owner panel, which is in English. */
export const REVISION_STATUS_LABELS: Readonly<Record<RevisionStatus, string>> = {
  draft: "Draft",
  sent: "Waiting for an answer",
  accepted: "Accepted",
  rejected: "Rejected",
  changes_requested: "Changes asked",
  expired: "Expired",
  superseded: "Replaced",
  discarded: "Put away",
};
export const REVISION_KIND_LABELS: Readonly<Record<RevisionKind, string>> = {
  initial: "First quotation",
  revision: "Revised",
  change_order: "Change after agreement",
  renewal: "Renewed",
};

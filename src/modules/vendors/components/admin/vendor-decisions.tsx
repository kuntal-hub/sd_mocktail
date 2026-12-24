"use client";

import { DecisionButton } from "@/components/admin/decision-button";
import { VENDOR_TRANSITIONS, type VendorStatus } from "@/core/service-types";
import { decideVendorAction } from "../../actions";

/** Only the decisions that are possible from the vendor's present status are offered (VEN-01). */
export function VendorDecisions({ id, name, status, told }: { id: string; name: string; status: VendorStatus; told: boolean }) {
  const next: readonly VendorStatus[] = VENDOR_TRANSITIONS[status];
  const notice = told ? "They get an email." : "They have no login, so nobody is told.";
  const decide = (to: VendorStatus) => (reason: string) => decideVendorAction({ id, from: status, to, reason });
  return (
    <div className="flex flex-wrap gap-3">
      {next.includes("approved") ? (
        <DecisionButton
          label={status === "suspended" ? "Reactivate" : "Approve"}
          title={`${status === "suspended" ? "Reactivate" : "Approve"} ${name}?`}
          description={`They can use the vendor panel and be given work. ${notice}`}
          done="Approved."
          action={decide("approved")}
        />
      ) : null}
      {next.includes("rejected") ? (
        <DecisionButton
          label="Reject"
          title={`Reject ${name}?`}
          description={`They see your reason and cannot use the vendor panel. ${notice}`}
          reasonLabel="Reason for the vendor"
          done="Rejected."
          destructive
          action={decide("rejected")}
        />
      ) : null}
      {next.includes("suspended") ? (
        <DecisionButton
          label="Suspend"
          title={`Suspend ${name}?`}
          description={`They see your reason and cannot use the vendor panel until you reactivate them. ${notice}`}
          reasonLabel="Reason for the vendor"
          done="Suspended."
          destructive
          action={decide("suspended")}
        />
      ) : null}
    </div>
  );
}

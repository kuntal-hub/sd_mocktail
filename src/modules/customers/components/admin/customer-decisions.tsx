"use client";

import { DecisionButton } from "@/components/admin/decision-button";
import { blockCustomerAction, removePersonalDetailsAction, unblockCustomerAction } from "../../actions";

export function CustomerDecisions({ id, name, blocked }: { id: string; name: string; blocked: boolean }) {
  return (
    <div className="flex flex-wrap gap-3">
      {blocked ? (
        <DecisionButton
          label="Unblock"
          title={`Unblock ${name}?`}
          description="They can sign in again."
          done="Unblocked."
          action={() => unblockCustomerAction(id)}
        />
      ) : (
        <DecisionButton
          label="Block"
          title={`Block ${name}?`}
          description="They are signed out everywhere at once and cannot sign in. Their records stay."
          done="Blocked and signed out."
          reasonLabel="Reason (only you see it)"
          destructive
          action={(reason) => blockCustomerAction({ id, reason })}
        />
      )}
      <DecisionButton
        label="Remove personal details"
        title={`Remove the personal details of ${name}?`}
        description="Deletes their login, name, contact details, addresses and your notes. Booking and payment records stay, without the name. This cannot be undone."
        done="Personal details removed."
        destructive
        action={() => removePersonalDetailsAction(id)}
      />
    </div>
  );
}

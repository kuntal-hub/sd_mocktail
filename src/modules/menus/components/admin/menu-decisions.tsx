"use client";

import { useRouter } from "next/navigation";
import { DecisionButton } from "@/components/admin/decision-button";
import { duplicateMenuTemplateAction, setMenuStatusAction } from "../../actions";
import type { MenuStatus } from "../../constants";

/** Show, hide, copy or archive a menu (MENU-03). */
export function MenuDecisions({ id, name, status }: { id: string; name: string; status: MenuStatus }) {
  const router = useRouter();
  const to = (next: MenuStatus) => () => setMenuStatusAction({ id, status: next });
  return (
    <div className="flex flex-wrap gap-3">
      {status === "draft" ? (
        <DecisionButton
          label="Offer to customers"
          title={`Offer “${name}”?`}
          description="Customers can start from this menu and change it to their taste."
          done="Customers can choose it now."
          action={to("active")}
        />
      ) : null}
      {status === "active" ? (
        <DecisionButton
          label="Hide"
          secondary
          title={`Hide “${name}”?`}
          description="It becomes a draft that only you can see."
          done="Hidden."
          action={to("draft")}
        />
      ) : null}
      {status === "archived" ? (
        <DecisionButton
          label="Bring back"
          title={`Bring back “${name}”?`}
          description="It comes back as a draft that only you can see."
          done="Back as a draft."
          action={to("draft")}
        />
      ) : null}
      <DecisionButton
        label="Make a copy"
        secondary
        title={`Copy “${name}”?`}
        description="You get a second menu with the same dishes, as a draft. The first one stays as it is."
        done="This is the copy. Give it its own name."
        action={async () => {
          const result = await duplicateMenuTemplateAction(id);
          if (result.ok) router.push(`/admin/menus/${result.data}`);
          return result;
        }}
      />
      {status === "archived" ? null : (
        <DecisionButton
          label="Archive"
          destructive
          title={`Archive “${name}”?`}
          description="It can no longer be chosen. Old quotations and bookings keep it."
          done="Archived."
          action={to("archived")}
        />
      )}
    </div>
  );
}

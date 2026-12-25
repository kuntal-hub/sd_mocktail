"use client";

import { useRouter } from "next/navigation";
import { DecisionButton } from "@/components/admin/decision-button";
import { duplicatePackageAction, setPackageStatusAction } from "../../actions";
import type { PackageStatus } from "../../constants";

/** Publish, hide, copy or archive a package (PKG-03). */
export function PackageDecisions({ id, name, status, priced }: { id: string; name: string; status: PackageStatus; priced: boolean }) {
  const router = useRouter();
  const to = (next: PackageStatus) => () => setPackageStatusAction({ id, status: next });
  return (
    <div className="flex flex-wrap gap-3">
      {status === "draft" || status === "inactive" ? (
        <DecisionButton
          label="Put on the website"
          title={`Put “${name}” on the website?`}
          description={
            priced
              ? "Customers can see it and make their own version of it."
              : "It has no base price yet, so customers will see “Price on Request”."
          }
          done="It is on the website."
          action={to("active")}
        />
      ) : null}
      {status === "active" ? (
        <DecisionButton
          label="Hide"
          secondary
          title={`Hide “${name}”?`}
          description="It disappears from the website. Customers who already made their own version keep it."
          done="Hidden."
          action={to("inactive")}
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
        description="You get a second package with the same content and price, as a draft and without pictures."
        done="This is the copy. Give it its own name."
        action={async () => {
          const result = await duplicatePackageAction(id);
          if (result.ok) router.push(`/admin/packages/${result.data}`);
          return result;
        }}
      />
      {status === "archived" ? null : (
        <DecisionButton
          label="Archive"
          destructive
          title={`Archive “${name}”?`}
          description="It can no longer be chosen. Customers' own versions, quotations and bookings keep their content."
          done="Archived."
          action={to("archived")}
        />
      )}
    </div>
  );
}

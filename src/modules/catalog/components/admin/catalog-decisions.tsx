"use client";

import { useRouter } from "next/navigation";
import { DecisionButton } from "@/components/admin/decision-button";
import type { Result } from "@/core/result";
import { archiveCategoryAction, archiveServicePriceAction, setServiceStatusAction } from "../../actions";
import type { ServiceStatus } from "../../constants";

/** Goes to `path` once the action has worked. */
function useThenGo(path: string) {
  const router = useRouter();
  return async (action: Promise<Result<unknown>>) => {
    const result = await action;
    if (result.ok) router.push(path);
    return result;
  };
}

export function ArchiveCategory({ id, name }: { id: string; name: string }) {
  const thenGo = useThenGo("/admin/service-categories");
  return (
    <DecisionButton
      label="Archive"
      destructive
      title={`Archive “${name}”?`}
      description="It disappears from the website and from your lists. You can bring it back later."
      done="Archived."
      action={() => thenGo(archiveCategoryAction(id))}
    />
  );
}

export function ArchiveServicePrice({ id, serviceId, name }: { id: string; serviceId: string; name: string }) {
  const thenGo = useThenGo(`/admin/services/${serviceId}`);
  return (
    <DecisionButton
      label="Remove this price"
      destructive
      title={`Remove ${name}?`}
      description="It is no longer offered. Quotations and bookings that used it keep their amounts."
      done="Price removed."
      action={() => thenGo(archiveServicePriceAction(id))}
    />
  );
}

/** Show, hide or archive a service (SRV-07). */
export function ServiceDecisions({ id, name, status }: { id: string; name: string; status: ServiceStatus }) {
  const to = (next: ServiceStatus) => () => setServiceStatusAction({ id, status: next });
  return (
    <div className="flex flex-wrap gap-3">
      {status === "draft" ? (
        <DecisionButton
          label="Show on the website"
          title={`Show “${name}”?`}
          description="Customers can see and choose it from now on. Without a price it says “Price on Request”."
          done="Now on the website."
          action={to("active")}
        />
      ) : null}
      {status === "active" ? (
        <DecisionButton
          label="Hide"
          secondary
          title={`Hide “${name}”?`}
          description="It becomes a draft that only you can see. Nothing is deleted."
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
      ) : (
        <DecisionButton
          label="Archive"
          destructive
          title={`Archive “${name}”?`}
          description="It can no longer be chosen. Old bookings keep it. Customers with an unfinished request that contains it are told, and shown other services."
          done="Archived."
          action={to("archived")}
        />
      )}
    </div>
  );
}

"use client";

import { useQuickAction } from "@/components/admin/fields";
import { Button } from "@/components/ui/button";
import { featureVendorAction } from "../../actions";

export function FeatureSwitch({ id, name, featured }: { id: string; name: string; featured: boolean }) {
  const { run, busy } = useQuickAction();
  return (
    <Button
      size="sm"
      variant={featured ? "quiet" : "secondary"}
      loading={busy}
      aria-label={featured ? `Stop featuring ${name}` : `Feature ${name}`}
      onClick={() => run(() => featureVendorAction({ id, featured: !featured }), featured ? "Not featured any more." : "Featured.")}
    >
      {featured ? "Stop featuring" : "Feature"}
    </Button>
  );
}
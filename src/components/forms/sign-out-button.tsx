"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";

/**
 * Signs out, then loads the sign-in page in full. Next.js keeps recent pages hidden in the browser;
 * a full load is what removes private screens from a shared phone or computer (D-094).
 */
export function SignOutButton({
  action,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "onClick" | "loading" | "type" | "action"> & {
  action: () => Promise<string>;
}) {
  const [busy, start] = React.useTransition();
  return (
    <Button
      type="button"
      loading={busy}
      onClick={() =>
        start(async () => {
          window.location.replace(await action());
        })
      }
      {...props}
    />
  );
}

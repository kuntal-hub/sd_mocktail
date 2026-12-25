"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { useErrorText } from "@/components/forms/use-action-form";
import { Button, type ButtonProps } from "@/components/ui/button";
import type { Result } from "@/core/result";

/** A button for a small, reversible change (move up, mark as read). Says so only when the server refuses. */
export function ActionButton({
  action,
  done,
  children,
  ...props
}: Omit<ButtonProps, "onClick" | "loading" | "action"> & { action: () => Promise<Result<unknown>>; done?: string }) {
  const text = useErrorText();
  const router = useRouter();
  const [busy, start] = React.useTransition();
  return (
    <Button
      type="button"
      {...props}
      loading={busy}
      onClick={() =>
        start(async () => {
          const result = await action().catch(() => null);
          if (!result?.ok) {
            toast.error(text(result ? result.error : { messageKey: "errors.offline" }));
            return;
          }
          if (done) toast.success(done);
          router.refresh();
        })
      }
    >
      {children}
    </Button>
  );
}

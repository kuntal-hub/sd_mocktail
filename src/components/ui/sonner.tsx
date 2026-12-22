"use client";

import { CircleCheckIcon, CircleXIcon, InfoIcon, LoaderCircleIcon, TriangleAlertIcon } from "lucide-react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

/**
 * Toasts (DESIGN-SYSTEM §6.1, §8): announced politely; call `toast.success` only after the server
 * confirms ("Quotation sent", never before). Errors say what happened and what to do next.
 * Use: `import { toast } from "sonner"`; render <Toaster /> once per root layout.
 */
function Toaster(props: ToasterProps) {
  return (
    <Sonner
      theme="light"
      position="bottom-center"
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-5 text-success" />,
        info: <InfoIcon className="size-5 text-info" />,
        warning: <TriangleAlertIcon className="size-5 text-warning" />,
        error: <CircleXIcon className="size-5 text-danger" />,
        loading: <LoaderCircleIcon className="size-5 animate-spin text-forest" />,
      }}
      toastOptions={{
        classNames: {
          toast: "!rounded-panel !border !border-line !bg-white !text-charcoal !shadow-float !font-sans !text-body !gap-3",
          description: "!text-charcoal-muted !text-small",
          actionButton: "!rounded-pill !bg-forest !text-ivory",
          cancelButton: "!rounded-pill",
        },
      }}
      {...props}
    />
  );
}

export { Toaster };

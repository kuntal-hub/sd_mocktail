"use client";

import { PrinterIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintButton({ label }: { label: string }) {
  return (
    <Button
      onClick={async () => {
        await document.fonts.ready;
        window.print();
      }}
    >
      <PrinterIcon aria-hidden="true" />
      {label}
    </Button>
  );
}

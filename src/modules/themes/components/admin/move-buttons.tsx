"use client";

import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import { ActionButton } from "@/components/admin/action-button";
import { moveThemeAction } from "../../actions";

export function MoveTheme({ id, name, first, last }: { id: string; name: string; first: boolean; last: boolean }) {
  return (
    <div className="flex">
      <ActionButton variant="quiet" size="icon" aria-label={`Move ${name} up`} disabled={first} action={() => moveThemeAction({ id, direction: "up" })}>
        <ArrowUpIcon />
      </ActionButton>
      <ActionButton variant="quiet" size="icon" aria-label={`Move ${name} down`} disabled={last} action={() => moveThemeAction({ id, direction: "down" })}>
        <ArrowDownIcon />
      </ActionButton>
    </div>
  );
}

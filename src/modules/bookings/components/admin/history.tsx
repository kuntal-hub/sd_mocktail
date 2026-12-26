import { Timeline } from "@/components/ui/timeline";
import { formatDateTime } from "@/core/dates";
import type { HistoryEntry } from "../../queries";

const WHO = { customer: "Customer", owner: "You", vendor: "Vendor", system: "Automatic" } as const;

/** WF-02: every step the booking took, oldest first, with who made it. */
export function History({ entries }: { entries: HistoryEntry[] }) {
  return (
    <Timeline
      entries={entries.map((e, i) => ({
        id: e.id,
        title: e.isCorrection ? `${e.label} (corrected)` : e.label,
        time: `${formatDateTime(new Date(e.at), "en")}, ${e.actor !== "owner" && e.person ? `${WHO[e.actor]} (${e.person})` : WHO[e.actor]}`,
        detail: e.note,
        state: i === entries.length - 1 ? "current" : "done",
      }))}
    />
  );
}

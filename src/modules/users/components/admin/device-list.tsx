"use client";

import { DecisionButton } from "@/components/admin/decision-button";
import { StatusPill } from "@/components/ui/badge";
import { formatDateTime } from "@/core/dates";
import { endSessionAction } from "../../actions";
import type { DeviceSession } from "../../queries";

export function DeviceList({ devices }: { devices: DeviceSession[] }) {
  return (
    <ul className="divide-y divide-line rounded-panel border border-line bg-white">
      {devices.map((d) => (
        <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="font-medium">{d.device}</p>
            <p className="text-charcoal-muted">Signed in {formatDateTime(d.signedInAt, "en")}</p>
          </div>
          {d.current ? (
            <StatusPill tone="success">This device</StatusPill>
          ) : (
            <DecisionButton
              label="Sign out"
              title={`Sign out ${d.device}?`}
              description="That device has to enter the password again."
              done="The device is signed out."
              destructive
              action={() => endSessionAction(d.id)}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

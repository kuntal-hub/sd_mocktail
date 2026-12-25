"use client";

import { RateGrid } from "@/components/admin/pricing/rate-grid";
import { CATERING_TYPES } from "@/core/pricing";
import { TYPE_NAMES } from "../../names";
import { itemLines, rangeName } from "../../ranges";
import type { CateringRatesForm } from "../../schema";

/** The rates of an old version, to read. */
export function VersionGrid({ rates }: { rates: CateringRatesForm }) {
  return (
    <div className="flex flex-col gap-8">
      {CATERING_TYPES.map((type) => (
        <section key={type}>
          <h2 className="mb-3 font-display text-h4 text-forest">{TYPE_NAMES[type]}</h2>
          {rates.cells[type].some((c) => c.price !== "") ? (
            <RateGrid
              readOnly
              caption={`Rate per plate for ${TYPE_NAMES[type]}`}
              side="price"
              // A row without any rate says nothing; the others show what was missing.
              rows={itemLines(type, rates).filter((r) => rates.cells[type].some((c) => c.itemSlabKey === r.key))}
              columns={rates.guestSlabs.map((s) => ({ key: s.key, label: rangeName(s, "guests"), name: rangeName(s, "guests") }))}
              cell={(row, column) => rates.cells[type].find((c) => c.itemSlabKey === row && c.guestSlabKey === column)}
            />
          ) : (
            <p className="text-charcoal-muted">No rates in this version: “Price on Request”.</p>
          )}
        </section>
      ))}
    </div>
  );
}

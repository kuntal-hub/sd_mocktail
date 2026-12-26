import { isLocalDate, type LocalDate, toLocalDate } from "@/core/dates";
import { SERVICE_KEYS, type ServiceKey } from "@/core/service-types";
import { COMPARE_WIDE } from "@/core/vendor-work";

/** What the comparison shows. It lives in the address, so it can be sent to the family and opened again. */
export interface Comparison {
  service: ServiceKey | null;
  vendorIds: string[];
  date: LocalDate | null;
  /** the customer's own event the vendor is chosen for */
  eventId: string | null;
}

type Query = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

/** Whatever is not understood is left out. A day that is over is no day to ask about. */
export function readComparison(query: Query, now = new Date()): Comparison {
  const date = one(query.date);
  const ids = one(query.vendors).split(",").filter((id) => /^[a-f0-9]{24}$/.test(id));
  const event = one(query.event);
  return {
    service: SERVICE_KEYS.find((k) => k === query.service) ?? null,
    vendorIds: [...new Set(ids)].slice(0, COMPARE_WIDE),
    date: isLocalDate(date) && date >= toLocalDate(now) ? date : null,
    eventId: /^[a-f0-9]{24}$/.test(event) ? event : null,
  };
}

export function compareHref({ service, vendorIds, date, eventId }: Comparison): string {
  const query = new URLSearchParams({
    ...(service ? { service } : {}),
    ...(vendorIds.length > 0 ? { vendors: vendorIds.join(",") } : {}),
    ...(date ? { date } : {}),
    ...(eventId ? { event: eventId } : {}),
  });
  return query.size > 0 ? `/compare?${query}` : "/compare";
}
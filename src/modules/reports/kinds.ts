import { formatDate, isLocalDate } from "@/core/dates";
import { formatINR } from "@/core/money";

/** The reports of FIN-02, in the order of the screen. The calculation of each is in reports.ts. */
export const REPORTS = [
  { key: "profit-loss", title: "Profit and loss", text: "From the gross price down to the net profit." },
  { key: "monthly", title: "Monthly", text: "Each month with its bookings, revenue, costs and profit." },
  { key: "daily", title: "Date-wise", text: "Each day with an event or an expense." },
  { key: "bookings", title: "Booking-wise", text: "What every booking brought in and what it left." },
  { key: "services", title: "Service-wise", text: "Revenue divided between services, in the ratio of the lines the customer accepted." },
  { key: "cash-flow", title: "Cash flow", text: "Money that really moved, on the day it moved." },
] as const;
export type ReportKey = (typeof REPORTS)[number]["key"];

export const findReport = (key: unknown) => REPORTS.find((r) => r.key === key);

export type Cell = string | number | null;
export interface ReportColumn {
  label: string;
  /** money cells are paise */
  kind: "text" | "date" | "month" | "count" | "money";
}
export interface ReportRow {
  id: string;
  cells: Cell[];
  href?: string;
  /** a result such as "Revenue", not one more item */
  strong?: boolean;
}
/** One structure for the screen, the paper and the CSV file, so the three cannot differ. */
export interface Report {
  key: ReportKey;
  title: string;
  text: string;
  columns: ReportColumn[];
  rows: ReportRow[];
  total: Cell[] | null;
  /** why these figures are not final */
  note: string | null;
}

export const reportPath = (key: ReportKey) => (key === "profit-loss" ? "/admin/profit-loss" : `/admin/reports/${key}`);

const MONTH = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
export const monthName = (day: string) => MONTH.format(new Date(`${day}T00:00:00Z`));

/** A cell in words, for the screen and the paper. A total has its own text in the first column. */
export function cellText(kind: ReportColumn["kind"], cell: Cell): string {
  if (cell === null) return "";
  if (kind === "money") return formatINR(Number(cell));
  if (kind === "date" && isLocalDate(cell)) return formatDate(cell, "en");
  if (kind === "month" && isLocalDate(cell)) return monthName(cell);
  return String(cell);
}

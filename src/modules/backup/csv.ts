import { isLocalDate, toLocalDate } from "@/core/dates";
import { choosePeriod, EXPENSE_CATEGORY_LABELS, PARTNER_ENTRY_LABELS } from "@/core/finance";
import { formatBp } from "@/core/money";
import { PAYMENT_METHOD_LABELS } from "@/core/payment-methods";
import { type CsvColumn, csvRupees, toCsv } from "@/lib/csv";
import type { BusinessContext } from "@/lib/db/scoped";
import { allCommissions } from "@/modules/commissions/queries";
import { allCustomers } from "@/modules/customers/queries";
import { allExpenses } from "@/modules/expenses/queries";
import { expenseCategoryParam } from "@/modules/expenses/schema";
import { allLedgerEntries, listAgreements, listPartners } from "@/modules/partnership/queries";
import { paymentName } from "@/modules/payments/constants";
import { allPayments } from "@/modules/payments/queries";
import { type Cell, findReport, type ReportKey } from "@/modules/reports/kinds";
import { buildReport } from "@/modules/reports/reports";
import { allVendorPayments } from "@/modules/vendorPayments/queries";
import { allVendors } from "@/modules/vendors/queries";
import { CSV_EXPORTS, type CsvExport } from "./exports";

type Load<Row> = (ctx: BusinessContext, params: URLSearchParams) => Promise<Row[]>;

const table =
  <Row>(load: Load<Row>, columns: CsvColumn<Row>[]) =>
  async (ctx: BusinessContext, params: URLSearchParams): Promise<string> =>
    toCsv(columns, await load(ctx, params));

type Address = Awaited<ReturnType<typeof allCustomers>>[number]["addresses"][number];
const oneLine = (a: Address) => [a.line1, a.line2, a.area, a.city, a.pin].filter(Boolean).join(", ");

const once = (names: string[]) => [...new Set(names)].join(", ");

const periodOf = (params: URLSearchParams) => choosePeriod(Object.fromEntries(params), toLocalDate()).period;

/** One entry for every name in exports.ts. A new module adds its line in both files. */
const BUILDERS: Record<CsvExport, (ctx: BusinessContext, params: URLSearchParams) => Promise<string>> = {
  customers: table(allCustomers, [
    { header: "Name", value: (r) => r.name },
    { header: "Phone", value: (r) => r.phone },
    { header: "Email", value: (r) => r.email },
    { header: "Language", value: (r) => (r.locale === "bn" ? "Bengali" : "English") },
    { header: "Has a login", value: (r) => r.registered },
    { header: "Blocked", value: (r) => r.blocked },
    { header: "Customer since", value: (r) => toLocalDate(r.createdAt) },
    { header: "Addresses", value: (r) => r.addresses.map(oneLine).join("\n") },
    { header: "Your notes", value: (r) => r.ownerNotes },
  ]),
  vendors: table(allVendors, [
    { header: "Business", value: (r) => r.businessName },
    { header: "Contact person", value: (r) => r.contactPerson },
    { header: "Phone", value: (r) => r.phone },
    { header: "Email", value: (r) => r.email },
    { header: "Services", value: (r) => r.serviceKeys.join(", ") },
    { header: "Areas", value: (r) => r.areaNotes },
    { header: "Status", value: (r) => r.status },
    { header: "Has a login", value: (r) => r.registered },
    { header: "In the list since", value: (r) => toLocalDate(r.createdAt) },
    { header: "Your notes", value: (r) => r.ownerNotes },
  ]),
  expenses: table(
    (ctx, params) =>
      allExpenses(ctx, {
        ...periodOf(params),
        category: expenseCategoryParam.parse(params.get("category")),
      }),
    [
      { header: "Number", value: (r) => r.number },
      { header: "Date", value: (r) => r.date },
      { header: "Category", value: (r) => EXPENSE_CATEGORY_LABELS[r.category] },
      { header: "Description", value: (r) => r.description },
      { header: "Booking", value: (r) => r.booking?.number ?? null },
      { header: "Amount", value: (r) => csvRupees(r.amountPaise) },
      { header: "Paid", value: (r) => csvRupees(r.paidPaise) },
      { header: "Still to pay", value: (r) => csvRupees(r.duePaise) },
      { header: "Payment dates", value: (r) => once(r.payments.map((p) => p.date)) },
      { header: "How", value: (r) => once(r.payments.map((p) => PAYMENT_METHOD_LABELS[p.method])) },
      { header: "Paid personally by", value: (r) => once(r.payments.flatMap((p) => p.partner?.name ?? [])) },
      { header: "Notes", value: (r) => r.notes },
      { header: "Void", value: (r) => r.status === "void" },
      { header: "Void reason", value: (r) => r.voidReason },
    ],
  ),
  payments: table((ctx, params) => allPayments(ctx, periodOf(params)), [
    { header: "Date", value: (r) => r.date },
    { header: "Customer", value: (r) => r.customer },
    { header: "Booking", value: (r) => r.bookingNumber },
    { header: "Receipt", value: (r) => r.receiptNumber },
    { header: "For", value: paymentName },
    { header: "Payment", value: (r) => (r.type === "payment" ? csvRupees(r.amountPaise) : null) },
    { header: "Refund", value: (r) => (r.type === "refund" ? csvRupees(r.amountPaise) : null) },
    { header: "How", value: (r) => PAYMENT_METHOD_LABELS[r.method] },
    { header: "Reference", value: (r) => r.reference },
    { header: "Status", value: (r) => (r.type === "refund" && r.status === "awaiting_verification" ? "taken off the price" : r.status.replaceAll("_", " ")) },
    { header: "Notes", value: (r) => r.notes },
    { header: "Reason", value: (r) => r.voidReason ?? r.reason },
  ]),
  "vendor-payments": table((ctx, params) => allVendorPayments(ctx, periodOf(params)), [
    { header: "Number", value: (r) => r.number },
    { header: "Date", value: (r) => r.date },
    { header: "Vendor", value: (r) => r.vendorName },
    { header: "Booking", value: (r) => r.bookingNumber },
    { header: "Paid", value: (r) => (r.type === "payment" ? csvRupees(r.amountPaise) : null) },
    { header: "Given back", value: (r) => (r.type === "return" ? csvRupees(r.amountPaise) : null) },
    { header: "How", value: (r) => PAYMENT_METHOD_LABELS[r.method] },
    { header: "Reference", value: (r) => r.reference },
    { header: "Notes", value: (r) => r.notes },
    { header: "Void", value: (r) => r.status === "void" },
    { header: "Void reason", value: (r) => r.voidReason },
  ]),
  commissions: table(allCommissions, [
    { header: "Booking", value: (r) => r.bookingNumber },
    { header: "Who", value: (r) => r.party },
    { header: "You pay", value: (r) => (r.direction === "payable" ? csvRupees(r.amountPaise) : null) },
    { header: "You receive", value: (r) => (r.direction === "receivable" ? csvRupees(r.amountPaise) : null) },
    { header: "Rate", value: (r) => (r.rateBp === null ? null : formatBp(r.rateBp)) },
    { header: "Of", value: (r) => (r.basePaise === null ? null : csvRupees(r.basePaise)) },
    { header: "Due by", value: (r) => r.dueDate },
    { header: "Status", value: (r) => r.status },
    { header: "Date of payment", value: (r) => r.paidOn },
    { header: "How", value: (r) => (r.method ? PAYMENT_METHOD_LABELS[r.method] : null) },
    { header: "Reference", value: (r) => r.reference },
    { header: "Notes", value: (r) => r.notes },
    { header: "Void reason", value: (r) => r.voidReason },
  ]),
  partners: table(listPartners, [
    { header: "Name", value: (r) => r.name },
    { header: "Partner since", value: (r) => r.joinedOn },
    { header: "Active", value: (r) => r.active },
    { header: "Contributed", value: (r) => csvRupees(r.totals.contributedPaise) },
    { header: "Paid personally", value: (r) => csvRupees(r.totals.expensesPaidPaise) },
    { header: "Profit shares", value: (r) => csvRupees(r.totals.distributedPaise) },
    { header: "Withdrawn", value: (r) => csvRupees(r.totals.withdrawnPaise) },
    { header: "Settled", value: (r) => csvRupees(r.totals.settledPaise) },
    { header: "Balance", value: (r) => csvRupees(r.totals.balancePaise) },
  ]),
  "partner-ledger": table(allLedgerEntries, [
    { header: "Date", value: (r) => r.date },
    { header: "Partner", value: (r) => r.partner },
    { header: "Entry", value: (r) => PARTNER_ENTRY_LABELS[r.type] },
    { header: "Added to balance", value: (r) => (r.direction === "in" ? csvRupees(r.amountPaise) : null) },
    { header: "Taken from balance", value: (r) => (r.direction === "out" ? csvRupees(r.amountPaise) : null) },
    { header: "How", value: (r) => (r.method ? PAYMENT_METHOD_LABELS[r.method] : null) },
    { header: "Reference", value: (r) => r.ref },
    { header: "Notes", value: (r) => r.notes },
    { header: "Void", value: (r) => r.status === "void" },
    { header: "Void reason", value: (r) => r.voidReason },
  ]),
  "partner-shares": table(
    async (ctx) => (await listAgreements(ctx)).flatMap((a) => a.shares.map((s) => ({ ...a, ...s }))),
    [
      { header: "In force from", value: (r) => r.effectiveFrom },
      { header: "Partner", value: (r) => r.name },
      { header: "Share", value: (r) => formatBp(r.percentBp) },
      { header: "Note", value: (r) => r.note },
      { header: "Void", value: (r) => r.status === "void" },
      { header: "Void reason", value: (r) => r.voidReason },
    ],
  ),
};

/** A report as its page shows it, for the same days, with its totals in the last line. */
async function reportCsv(ctx: BusinessContext, key: ReportKey, params: URLSearchParams): Promise<string> {
  const projection = params.get("view") === "projection" && key !== "cash-flow";
  const { columns, rows, total } = await buildReport(ctx, key, periodOf(params), projection ? "projection" : "actual");
  return toCsv(
    columns.map(({ label, kind }, i) => ({
      header: i === 0 && projection ? `${label} (projection)` : label,
      value: (cells: Cell[]) => {
        const cell = cells[i] ?? null;
        if (kind === "money") return csvRupees(cell as number | null);
        return kind === "month" && isLocalDate(cell) ? cell.slice(0, 7) : cell;
      },
    })),
    [...rows.map((r) => r.cells), ...(total ? [total] : [])],
  );
}

/** The CSV file for a name in the address, or null when there is no such export. */
export async function buildCsv(ctx: BusinessContext, name: string, params: URLSearchParams): Promise<string | null> {
  const report = name.startsWith("report-") ? findReport(name.slice("report-".length)) : undefined;
  if (report) return reportCsv(ctx, report.key, params);
  const known = CSV_EXPORTS.find((e) => e.key === name);
  return known ? BUILDERS[known.key](ctx, params) : null;
}

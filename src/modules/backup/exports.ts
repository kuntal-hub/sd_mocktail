/** The CSV files of the Backup & Export screen, in its order. The columns are in csv.ts. */
export const CSV_EXPORTS = [
  { key: "customers", label: "Customers", text: "Contact details, addresses and your notes." },
  { key: "vendors", label: "Vendors", text: "Contact details, services, status and your notes." },
  { key: "expenses", label: "Expenses", text: "All time, void ones included and marked." },
  { key: "payments", label: "Customer payments", text: "Payments and refunds, with their receipt numbers and status." },
  { key: "vendor-payments", label: "Vendor payments", text: "What vendors were paid and gave back." },
  { key: "commissions", label: "Commissions", text: "What you pay and receive, open and paid." },
  { key: "partners", label: "Partners", text: "Each partner with totals and balance." },
  { key: "partner-ledger", label: "Partner ledger", text: "Every entry, void ones included and marked." },
  { key: "partner-shares", label: "Profit shares", text: "Every share agreement with its first day." },
] as const satisfies readonly { key: string; label: string; text: string }[];

export type CsvExport = (typeof CSV_EXPORTS)[number]["key"];

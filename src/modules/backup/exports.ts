/** The CSV files of the Backup & Export screen, in its order. The columns are in csv.ts. */
export const CSV_EXPORTS = [
  { key: "customers", label: "Customers", text: "Contact details, addresses and your notes." },
  { key: "vendors", label: "Vendors", text: "Contact details, services, status and your notes." },
  { key: "expenses", label: "Expenses", text: "All time, void ones included and marked." },
  { key: "partners", label: "Partners", text: "Each partner with totals and balance." },
  { key: "partner-ledger", label: "Partner ledger", text: "Every entry, void ones included and marked." },
  { key: "partner-shares", label: "Profit shares", text: "Every share agreement with its first day." },
] as const satisfies readonly { key: string; label: string; text: string }[];

export type CsvExport = (typeof CSV_EXPORTS)[number]["key"];

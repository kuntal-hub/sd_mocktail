import { isPaise, type Paise } from "@/core/money";

/**
 * CSV for exports and imports. Written files open correctly in Excel and LibreOffice, including
 * Bengali text (UTF-8 with BOM, CRLF), and can never run a formula there (SEC-08, ARCHITECTURE §10).
 */

const BOM = "\uFEFF";

/** A plain decimal number that is safe to write without the formula guard, even when negative. */
export interface CsvNumber {
  readonly csvNumber: string;
}

export type CsvCell = string | number | boolean | Date | CsvNumber | null | undefined;

/** Paise as plain rupees with two decimals, "-1140.05", so spreadsheets can add them up. */
export function csvRupees(paise: Paise | null | undefined): CsvNumber | null {
  if (paise === null || paise === undefined) return null; // a missing amount stays empty, never 0
  if (!isPaise(paise)) throw new RangeError("amount must be a safe integer number of paise");
  const magnitude = Math.abs(paise);
  const fraction = String(magnitude % 100).padStart(2, "0");
  return { csvNumber: `${paise < 0 ? "-" : ""}${Math.floor(magnitude / 100)}.${fraction}` };
}

/**
 * Spreadsheets run a cell that starts with one of these as a formula. The full-width forms are what
 * some East Asian versions of Excel accept too.
 */
const FORMULA_START = /^[=+\-@\t\r\n\uFF1D\uFF0B\uFF0D\uFF20]/;

/** Puts ' in front of text a spreadsheet would run as a formula. */
export function guardFormula(text: string): string {
  return FORMULA_START.test(text) ? `'${text}` : text;
}

/** Takes the guard off again, for a file that was exported here and is imported back. */
export function unguardFormula(text: string): string {
  return text.startsWith("'") && FORMULA_START.test(text.slice(1)) ? text.slice(1) : text;
}

function cellText(cell: CsvCell): string {
  if (cell === null || cell === undefined) return "";
  if (typeof cell === "string") return guardFormula(cell);
  if (typeof cell === "number") {
    if (!Number.isFinite(cell)) throw new RangeError("a CSV number must be finite");
    return String(cell);
  }
  if (typeof cell === "boolean") return cell ? "yes" : "no";
  if (cell instanceof Date) return cell.toISOString();
  if (!/^-?\d+(\.\d+)?$/.test(cell.csvNumber)) throw new RangeError("not a plain number");
  return cell.csvNumber;
}

function quote(text: string): string {
  return /[",\r\n]|^\s|\s$/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export interface CsvColumn<Row> {
  header: string;
  value: (row: Row) => CsvCell;
}

/** One header line and one line per row. The result starts with a BOM, which Excel needs for Bengali. */
export function toCsv<Row>(columns: readonly CsvColumn<Row>[], rows: Iterable<Row>): string {
  if (columns.length === 0) throw new RangeError("a CSV file needs at least one column");
  const line = (cells: CsvCell[]) => `${cells.map((c) => quote(cellText(c))).join(",")}\r\n`;
  let out = BOM + line(columns.map((c) => c.header));
  for (const row of rows) out += line(columns.map((c) => c.value(row)));
  return out;
}

export type CsvProblem =
  | "unclosed_quote" // a " was opened and the file ended
  | "stray_quote" // a " in the middle of an unquoted cell
  | "text_after_quote" // "abc"def
  | "wrong_cell_count" // more or fewer cells than the header
  | "missing_header"
  | "duplicate_header"
  | "empty_file";

/** A file that cannot be read safely. `line` counts from 1, as spreadsheets and editors do. */
export class CsvError extends Error {
  constructor(
    readonly problem: CsvProblem,
    readonly line: number,
    readonly detail?: string,
  ) {
    super(`CSV line ${line}: ${problem}${detail ? ` (${detail})` : ""}`);
    this.name = "CsvError";
  }
}

export interface CsvLine {
  /** Line in the file where this row starts; a cell with line breaks makes rows span several. */
  line: number;
  cells: string[];
}

/** Reads comma-separated text strictly (RFC 4180): anything doubtful is an error, never a guess. Empty lines are skipped. */
export function parseCsv(input: string): CsvLine[] {
  const text = input.startsWith(BOM) ? input.slice(1) : input;
  const rows: CsvLine[] = [];
  let line = 1;
  let i = 0;

  while (i < text.length) {
    const row: CsvLine = { line, cells: [] };
    let quotedRow = false;
    for (;;) {
      let cell = "";
      if (text[i] === '"') {
        quotedRow = true;
        const opened = line;
        i += 1;
        for (;;) {
          if (i >= text.length) throw new CsvError("unclosed_quote", opened);
          const ch = text[i]!;
          if (ch === '"') {
            if (text[i + 1] !== '"') break;
            i += 1;
          } else if (ch === "\n" || (ch === "\r" && text[i + 1] !== "\n")) {
            line += 1;
          }
          cell += ch;
          i += 1;
        }
        i += 1;
        if (i < text.length && !/[,\r\n]/.test(text[i]!)) throw new CsvError("text_after_quote", line);
      } else {
        const start = i;
        while (i < text.length && !/[,\r\n]/.test(text[i]!)) {
          if (text[i] === '"') throw new CsvError("stray_quote", line);
          i += 1;
        }
        cell = text.slice(start, i);
      }
      row.cells.push(cell);
      if (text[i] !== ",") break;
      i += 1;
    }
    if (text[i] === "\r") i += 1;
    if (text[i] === "\n") i += 1;
    line += 1;
    if (row.cells.length > 1 || row.cells[0] !== "" || quotedRow) rows.push(row);
  }
  return rows;
}

export interface CsvRecord<Header extends string> {
  line: number;
  values: Record<Header, string>;
}

/**
 * Reads a table whose first line names the columns. Every name in `headers` must be there; the order
 * does not matter and other columns are ignored. Cells and names are trimmed. Names match without
 * regard to capitals.
 */
export function parseCsvTable<Header extends string>(input: string, headers: readonly Header[]): CsvRecord<Header>[] {
  const [first, ...rows] = parseCsv(input);
  if (!first) throw new CsvError("empty_file", 1);
  const names = first.cells.map((c) => c.trim().toLowerCase());
  const index = new Map<Header, number>();
  for (const header of headers) {
    const name = header.toLowerCase();
    const at = names.indexOf(name);
    if (at < 0) throw new CsvError("missing_header", first.line, header);
    if (names.indexOf(name, at + 1) >= 0) throw new CsvError("duplicate_header", first.line, header);
    index.set(header, at);
  }
  return rows.map(({ line, cells }) => {
    if (cells.length !== names.length) throw new CsvError("wrong_cell_count", line, `${cells.length} of ${names.length}`);
    const values = {} as Record<Header, string>;
    for (const [header, at] of index) values[header] = cells[at]!.trim();
    return { line, values };
  });
}

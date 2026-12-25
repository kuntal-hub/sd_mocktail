import { z } from "zod";
import { isPaise } from "@/core/money";
import { type CsvColumn, CsvError, csvRupees, parseCsvTable, toCsv, unguardFormula } from "@/lib/csv";
import { optionalRupees } from "@/modules/pricing/rule-input";
import { DIETS, TIERS } from "./constants";
import type { MenuItemDoc } from "./model";

/** The dish list as a spreadsheet (FOOD-03): the file that is exported can be edited and imported again. */
type ExportRow = MenuItemDoc & { categorySlug: string };

const COLUMNS = [
  { header: "code", value: (d) => d.slug },
  { header: "name_en", value: (d) => d.nameEn },
  { header: "name_bn", value: (d) => d.nameBn },
  { header: "category", value: (d) => d.categorySlug },
  { header: "diet", value: (d) => d.diet },
  { header: "tier", value: (d) => d.tier },
  { header: "live_counter", value: (d) => d.isLiveCounter },
  { header: "counts_as_item", value: (d) => d.countsTowardSlab },
  { header: "selling_price", value: (d) => csvRupees(d.sellingPaise) },
  { header: "own_cost", value: (d) => csvRupees(d.internalCostPaise) },
  { header: "premium_surcharge", value: (d) => csvRupees(d.premiumSurchargePaise) },
  { header: "description_en", value: (d) => d.description.en },
  { header: "description_bn", value: (d) => d.description.bn },
  { header: "other_spellings", value: (d) => d.searchKeywords.join(", ") },
  { header: "available", value: (d) => d.available },
  { header: "in_use", value: (d) => d.active },
] as const satisfies readonly CsvColumn<ExportRow>[];
type Header = (typeof COLUMNS)[number]["header"];
const HEADERS = COLUMNS.map((c) => c.header) as Header[];

export const dishCsv = (rows: ExportRow[]): string => toCsv<ExportRow>(COLUMNS, rows);

export interface CsvDish {
  line: number;
  /** "" for a new dish */
  slug: string;
  set: Pick<
    MenuItemDoc,
    | "nameEn"
    | "nameBn"
    | "categoryId"
    | "diet"
    | "tier"
    | "isLiveCounter"
    | "countsTowardSlab"
    | "sellingPaise"
    | "internalCostPaise"
    | "premiumSurchargePaise"
    | "description"
    | "searchKeywords"
    | "available"
    | "active"
  >;
}

export interface ImportProblem {
  line: number;
  text: string;
}

const MAX_ROWS = 2000;
const text = (max: number) => z.string().max(max);

/**
 * Reads the file strictly: one doubtful cell and nothing is imported. The words are for the owner,
 * in English like the rest of the panel.
 */
export function readDishCsv(
  input: string,
  categories: Map<string, MenuItemDoc["categoryId"]>,
  keywords: (text: string) => string[],
): { dishes: CsvDish[]; problems: ImportProblem[] } {
  let table;
  try {
    table = parseCsvTable(input, HEADERS);
  } catch (error) {
    if (!(error instanceof CsvError)) throw error;
    return { dishes: [], problems: [{ line: error.line, text: FILE_PROBLEMS[error.problem](error.detail ?? "") }] };
  }
  if (table.length > MAX_ROWS) {
    return { dishes: [], problems: [{ line: MAX_ROWS + 2, text: `The file has more than ${MAX_ROWS} dishes. Import it in parts.` }] };
  }

  const problems: ImportProblem[] = [];
  const seen = new Map<string, number>();
  const dishes = table.map(({ line, values }): CsvDish => {
    const wrong = (header: Header, say: string) => problems.push({ line, text: `${header}: ${say}` });
    const read = (header: Header, max: number) => {
      const value = unguardFormula(values[header]);
      if (!text(max).safeParse(value).success) wrong(header, `this is longer than ${max} characters.`);
      return value;
    };
    const oneOf = <T extends string>(header: Header, options: readonly T[], empty: T): T => {
      const value = values[header].toLowerCase();
      const found = value === "" ? empty : options.find((o) => o === value);
      if (!found) wrong(header, `“${values[header]}” is not one of ${options.join(", ")}.`);
      return found ?? empty;
    };
    const yes = (header: Header, empty: "yes" | "no") => oneOf(header, ["yes", "no", "true", "false"], empty).match(/yes|true/) !== null;
    const money = (header: Header) => {
      const parsed = optionalRupees.safeParse(values[header]);
      if (parsed.success && (parsed.data === null || isPaise(parsed.data))) return parsed.data;
      wrong(header, `“${values[header]}” is not an amount in rupees. Leave it empty when there is no price.`);
      return null;
    };

    const slug = values.code.toLowerCase();
    const before = slug ? seen.get(slug) : undefined;
    if (before) wrong("code", `the same dish is also in line ${before}.`);
    seen.set(slug, line);
    const nameEn = read("name_en", 120);
    if (!nameEn) wrong("name_en", "every dish needs an English name.");
    const categoryId = categories.get(values.category.toLowerCase());
    if (!categoryId) wrong("category", `there is no category “${values.category}”. Use one of: ${[...categories.keys()].join(", ")}.`);
    const isLiveCounter = yes("live_counter", "no");
    const tier = oneOf("tier", TIERS, "normal");
    const surcharge = money("premium_surcharge");
    if (surcharge !== null && tier !== "premium") wrong("premium_surcharge", "only a premium dish has a surcharge. Set tier to premium, or empty this.");
    return {
      line,
      slug,
      set: {
        nameEn,
        nameBn: read("name_bn", 120),
        categoryId: categoryId!, // a missing one is a problem above, and then nothing is saved
        diet: oneOf("diet", DIETS, "veg"),
        tier,
        isLiveCounter,
        countsTowardSlab: yes("counts_as_item", isLiveCounter ? "no" : "yes"),
        sellingPaise: money("selling_price"),
        internalCostPaise: money("own_cost"),
        premiumSurchargePaise: surcharge,
        description: { en: read("description_en", 500), bn: read("description_bn", 500) },
        searchKeywords: keywords(read("other_spellings", 500)),
        available: yes("available", "yes"),
        active: yes("in_use", "yes"),
      },
    };
  });
  return { dishes, problems };
}

const FILE_PROBLEMS: Record<CsvError["problem"], (detail: string) => string> = {
  unclosed_quote: () => 'A cell starts with " and never ends.',
  stray_quote: () => 'There is a " in the middle of a cell.',
  text_after_quote: () => 'There is text after a closing ".',
  wrong_cell_count: (detail) => `This line has ${detail} cells. Save the file again from your spreadsheet as CSV.`,
  missing_header: (name) => `The column “${name}” is missing. Export the list first and use that file.`,
  duplicate_header: (name) => `The column “${name}” is there twice.`,
  empty_file: () => "The file is empty.",
};

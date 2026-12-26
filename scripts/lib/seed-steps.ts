import type { BusinessContext } from "../../src/lib/db/scoped";

/**
 * Real starting data (D-024), in order. Used by `pnpm seed` and by the browser-test server, so both
 * always have the same data. Every step must be safe to run again: it adds what is missing and never
 * changes a row that exists. No prices, no demo data. Import inside `run`: the environment is loaded
 * first.
 */
export interface SeedStep {
  label: string;
  /** Returns how many rows it added. */
  run: (ctx: BusinessContext) => Promise<number>;
}

export const SEED_STEPS: SeedStep[] = [
  {
    label: "Service categories, event types and add-on services",
    run: async (ctx) => (await import("../../src/modules/catalog/service")).seedCatalog(ctx),
  },
  {
    label: "Theme collections",
    run: async (ctx) => (await import("../../src/modules/themes/service")).ensureThemes(ctx),
  },
  {
    label: "Dish categories and the dishes of the sample menu",
    run: async (ctx) => (await import("../../src/modules/food/service")).seedFood(ctx),
  },
  {
    label: "Sample menu",
    run: async (ctx) => (await import("../../src/modules/menus/service")).seedMenus(ctx),
  },
  {
    label: "Catering ranges and types (no rates)",
    run: async (ctx) => (await import("../../src/modules/catering/service")).seedCatering(ctx),
  },
  {
    label: "Catering Base Package (no price, not on the website)",
    run: async (ctx) => (await import("../../src/modules/packages/service")).seedPackages(ctx),
  },
];

export async function runSeedSteps(ctx: BusinessContext): Promise<void> {
  for (const step of SEED_STEPS) {
    const added = await step.run(ctx);
    console.log(`${step.label}: ${added === 0 ? "nothing to add" : `${added} added`}.`);
  }
}

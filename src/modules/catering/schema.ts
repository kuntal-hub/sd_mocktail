import { z } from "zod";
import { ANY_ITEMS, CATERING_TYPES, checkSlabs, COMPONENT_KEYS, COMPONENT_MODES, SERVING_COMPONENTS } from "@/core/pricing";
import { emptyableText, version } from "@/core/validation";
import { optionalCount, optionalRupees, ruleInput, SLAB_MESSAGES } from "@/modules/pricing/rule-input";

const each = <K extends string, V extends z.ZodType>(keys: readonly K[], value: V) =>
  z.object(Object.fromEntries(keys.map((k) => [k, value])) as Record<K, V>);

const note = emptyableText(300);

/** Catering Management: what each type covers, and what the extras cost (§9.3). */
export const cateringTypesInput = z.object({
  /** the configuration version the form was opened with */
  version,
  types: each(
    CATERING_TYPES,
    z.object({
      enabled: z.boolean(),
      servingMode: z.enum(["included", "separate"]),
      components: each(COMPONENT_KEYS, z.object({ mode: z.enum(COMPONENT_MODES), rule: ruleInput })),
    }),
  ),
})
  .refine((v) => SERVING_COMPONENTS.every((key) => v.types.FOOD_ONLY.components[key].mode !== "included"), {
    // Food Only never contains serving; only the customer can add it (§9.3).
    path: ["types", "FOOD_ONLY"],
    message: "validation.invalid",
  });
export type CateringTypesInput = z.output<typeof cateringTypesInput>;
export type CateringTypesForm = z.input<typeof cateringTypesInput>;

const slabKey = z.string().regex(/^[a-z][a-z0-9]{0,30}$/);
const slabList = z
  .array(z.object({ key: slabKey, min: optionalCount, max: optionalCount }))
  .max(20)
  .superRefine((rows, ctx) => {
    const wrong = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
    const problems = checkSlabs(rows.map((r) => ({ min: r.min ?? NaN, max: r.max })));
    for (const p of problems) {
      const [field, message] = SLAB_MESSAGES[p.problem];
      wrong([p.index, field], `pricing.errors.${message}`);
    }
    if (new Set(rows.map((r) => r.key)).size !== rows.length) wrong([], "validation.invalid");
  })
  .transform((rows) => rows.map((r) => ({ key: r.key, min: r.min ?? 1, max: r.max })));

/** Catering Pricing Manager: the ranges and the rate table (§9.2). */
export const cateringRatesInput = z
  .object({
    version,
    note,
    itemSlabs: slabList,
    guestSlabs: slabList,
    cells: each(
      CATERING_TYPES,
      z
        .array(
          z.object({
            itemSlabKey: z.union([z.literal(ANY_ITEMS), slabKey]),
            guestSlabKey: slabKey,
            price: optionalRupees,
            cost: optionalRupees,
          }),
        )
        .max(21 * 20),
    ),
  })
  .superRefine((v, ctx) => {
    const items = new Set([ANY_ITEMS, ...v.itemSlabs.map((s) => s.key)]);
    const guests = new Set(v.guestSlabs.map((s) => s.key));
    for (const type of CATERING_TYPES) {
      const seen = new Set<string>();
      v.cells[type].forEach((c, i) => {
        const place = `${c.itemSlabKey} ${c.guestSlabKey}`;
        if (!items.has(c.itemSlabKey) || !guests.has(c.guestSlabKey) || seen.has(place)) {
          ctx.addIssue({ code: "custom", path: ["cells", type, i], message: "validation.invalid" });
        }
        seen.add(place);
      });
    }
  });
export type CateringRatesInput = z.output<typeof cateringRatesInput>;
export type CateringRatesForm = z.input<typeof cateringRatesInput>;

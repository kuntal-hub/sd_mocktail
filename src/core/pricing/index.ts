/**
 * The pricing engine (§9). Safe for browsers: nothing exported here knows a cost. The owner's costs
 * are in ./cost, which only server code can import.
 */
export { price } from "./engine";
export { packageOffset, pricePackage } from "./packages";
export { type FromPrice, fromPriceOf, ruleFromPrice } from "./rules";
export { adjustPrice } from "./adjust";
export {
  advanceOf,
  compareQuotationLines,
  isDerivedLine,
  isPackagePart,
  type LineChange,
  priceQuotation,
  type QuotationAdjustments,
  type QuotationPrice,
  type QuotationTotals,
} from "./quotation";
export { checkSlabs, findSlab, type SlabProblem, slabLabel } from "./slabs";
export * from "./types";

/**
 * The pricing engine (§9). Safe for browsers: nothing exported here knows a cost. The owner's costs
 * are in ./cost, which only server code can import.
 */
export { price } from "./engine";
export { packageOffset, pricePackage } from "./packages";
export { type FromPrice, fromPriceOf } from "./rules";
export { checkSlabs, findSlab, type SlabProblem, slabLabel } from "./slabs";
export * from "./types";

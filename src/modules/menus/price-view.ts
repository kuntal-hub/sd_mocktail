import type { PriceView } from "@/components/ui/price/price-display";
import type { SavedPrice } from "./draft";

/** A saved estimate as the price component shows it: on request, partly priced or priced. */
export const savedPriceView = (price: SavedPrice): PriceView =>
  price.status === "ON_REQUEST" || price.totalPaise === null
    ? { status: "ON_REQUEST" }
    : price.status === "PARTIAL"
      ? { status: "PARTIAL", total: price.totalPaise, onRequest: [] }
      : { status: "PRICED", total: price.totalPaise };

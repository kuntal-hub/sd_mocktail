import type { ServiceKey } from "@/core/service-types";

/** The objects that can stand at the top of a page. Each also has a drawn picture in public/stage. */
export type CastName = ServiceKey | "mandap" | "feast" | "letter" | "places" | "quotation" | "customise";

/** What the page may ask of a scene at its top. */
export interface TopStage {
  drag: (dx: number) => void;
  release: (speed: number) => void;
  /** The object under a point of the canvas, or -1. */
  at: (x: number, y: number) => number;
  hover: (i: number) => void;
  /** An object answers a tap. */
  poke: (i: number) => void;
}

/** The object of one service: that of its category, except the mandap, which has its own. */
export const serviceCast = (slug: string, category: ServiceKey | null): ServiceKey | "mandap" => (slug === "mandap" ? "mandap" : (category ?? "custom"));

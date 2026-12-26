import type { Paise } from "./money";

const STEPS = [1, 2, 2.5, 5, 10];

/** Round amounts for the axis of a money chart, from zero to at least the largest value: two to six of them. */
export function moneyTicks(largest: Paise): Paise[] {
  const rupees = Math.max(1, largest / 100);
  const power = 10 ** Math.floor(Math.log10(rupees / 4));
  // Never less than a rupee, so every tick stays a whole number of paise.
  const step = Math.max(100, Math.round((STEPS.find((s) => s * power * 4 >= rupees) ?? 10) * power * 100));
  const ticks = [0, step];
  while (ticks.at(-1)! < largest) ticks.push(ticks.at(-1)! + step);
  return ticks;
}

/** ₹50K, ₹1.5L, ₹2Cr: short amounts for an axis, in the units people here count in. */
export function shortRupees(paise: Paise): string {
  const rupees = paise / 100;
  const short = (n: number) => String(Math.round(n * 100) / 100);
  if (rupees >= 1_00_00_000) return `₹${short(rupees / 1_00_00_000)}Cr`;
  if (rupees >= 1_00_000) return `₹${short(rupees / 1_00_000)}L`;
  if (rupees >= 1_000) return `₹${short(rupees / 1_000)}K`;
  return `₹${short(rupees)}`;
}

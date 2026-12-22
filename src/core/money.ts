/**
 * Money is stored and calculated in integer paise (requirements §4.3, D-014, D-036).
 * Never use floating-point rupees. `null` means "price missing" and is never treated as 0.
 */

/** Integer number of paise. Always a safe integer. */
export type Paise = number;

/** Basis points: 1% = 100, 100% = 10_000. */
export type Bp = number;

export const PAISE_PER_RUPEE = 100;
export const BP_100_PERCENT = 10_000;

export function isPaise(value: unknown): value is Paise {
  return typeof value === "number" && Number.isSafeInteger(value);
}

export function assertPaise(value: unknown, label = "amount"): asserts value is Paise {
  if (!isPaise(value)) {
    throw new RangeError(`${label} must be a safe integer number of paise, got ${String(value)}`);
  }
}

/**
 * Integer division rounded to the nearest integer, halves away from zero.
 * Done in BigInt so products such as paise × basis points never lose precision.
 */
export function divideRounded(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) throw new RangeError("division by zero");
  const negative = numerator < 0n !== denominator < 0n;
  const n = numerator < 0n ? -numerator : numerator;
  const d = denominator < 0n ? -denominator : denominator;
  const quotient = n / d;
  const remainder = n % d;
  const rounded = remainder * 2n >= d ? quotient + 1n : quotient;
  return negative ? -rounded : rounded;
}

function toSafeNumber(value: bigint, label: string): Paise {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) throw new RangeError(`${label} is too large`);
  return n;
}

/** `paise × quantity`, exact. Used for rate × guests, rate × hours, etc. */
export function multiply(paise: Paise, quantity: number): Paise {
  assertPaise(paise);
  if (!Number.isSafeInteger(quantity)) throw new RangeError("quantity must be an integer");
  return toSafeNumber(BigInt(paise) * BigInt(quantity), "product");
}

/** A percentage of an amount, rounded to the nearest paisa (half away from zero). */
export function percentOf(paise: Paise, bp: Bp): Paise {
  assertPaise(paise);
  if (!Number.isSafeInteger(bp)) throw new RangeError("basis points must be an integer");
  return toSafeNumber(divideRounded(BigInt(paise) * BigInt(bp), BigInt(BP_100_PERCENT)), "percentage");
}

/** `paise × numerator / denominator`, rounded to the nearest paisa. Used for proportional splits. */
export function proportion(paise: Paise, numerator: number, denominator: number): Paise {
  assertPaise(paise);
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator)) {
    throw new RangeError("proportion terms must be integers");
  }
  return toSafeNumber(
    divideRounded(BigInt(paise) * BigInt(numerator), BigInt(denominator)),
    "proportion",
  );
}

export function sum(amounts: readonly Paise[]): Paise {
  let total = 0n;
  for (const a of amounts) {
    assertPaise(a);
    total += BigInt(a);
  }
  return toSafeNumber(total, "sum");
}

export interface RupeeRounding {
  /** The total rounded to whole rupees, still in paise. */
  total: Paise;
  /** `total − original`; shown as its own "Rounding" line when non-zero. */
  adjustment: Paise;
}

/**
 * Rounds only the final total to the nearest rupee (D-036): 50 paise and above round up.
 * Negative totals round symmetrically.
 */
export function roundToRupee(paise: Paise): RupeeRounding {
  assertPaise(paise);
  const magnitude = Math.abs(paise);
  const roundedMagnitude = Math.floor((magnitude + 50) / PAISE_PER_RUPEE) * PAISE_PER_RUPEE;
  const total = paise < 0 ? -roundedMagnitude : roundedMagnitude;
  return { total, adjustment: total - paise };
}

/** Whole rupees to paise. */
export function fromRupees(rupees: number): Paise {
  if (!Number.isSafeInteger(rupees)) throw new RangeError("rupees must be a whole number");
  return multiply(rupees, PAISE_PER_RUPEE);
}

/**
 * Parses what a person typed in a money field ("1,14,000", "1140.5", "₹ 250") into paise.
 * Returns null for anything that is not a non-negative amount with at most two decimals.
 * String parsing avoids floating-point errors such as 0.1 + 0.2.
 */
export function parseRupees(input: string): Paise | null {
  const cleaned = input.replace(/[₹,\s]/g, "").replace(/^Rs\.?/i, "");
  const match = /^(\d{1,13})(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;
  const whole = match[1] ?? "0";
  const fraction = (match[2] ?? "").padEnd(2, "0");
  const value = BigInt(whole) * 100n + BigInt(fraction);
  const n = Number(value);
  return Number.isSafeInteger(n) ? n : null;
}

/** Indian digit grouping: 114000 → "1,14,000". Western digits in every language (§4.3). */
function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const last3 = digits.slice(-3);
  let rest = digits.slice(0, -3);
  const groups: string[] = [];
  while (rest.length > 2) {
    groups.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest.length > 0) groups.unshift(rest);
  return `${groups.join(",")},${last3}`;
}

export interface FormatOptions {
  /** "auto" shows paise only when non-zero (default); "always" shows two decimals; "never" rounds to rupees for display only. */
  paise?: "auto" | "always" | "never";
  /** Prefix with ₹ (default true). */
  symbol?: boolean;
  /** Show "+" for positive amounts, for difference lines. */
  signed?: boolean;
}

/** Formats paise for display: 11400000 → "₹1,14,000"; 50 → "₹0.50"; -2500 → "-₹25". */
export function formatINR(paise: Paise, options: FormatOptions = {}): string {
  assertPaise(paise);
  const { paise: paiseMode = "auto", symbol = true, signed = false } = options;
  const negative = paise < 0;
  let magnitude = Math.abs(paise);
  if (paiseMode === "never") magnitude = roundToRupee(magnitude).total;
  const rupees = Math.floor(magnitude / PAISE_PER_RUPEE);
  const rest = magnitude % PAISE_PER_RUPEE;
  const showFraction = paiseMode === "always" || (paiseMode === "auto" && rest !== 0);
  const body = groupIndian(String(rupees)) + (showFraction ? `.${String(rest).padStart(2, "0")}` : "");
  // ASCII "-" (not U+2212) so amounts paste correctly into spreadsheets.
  const sign = negative ? "-" : signed && paise > 0 ? "+" : "";
  return `${sign}${symbol ? "₹" : ""}${body}`;
}

/** 500 → "5%"; 1250 → "12.5%". */
export function formatBp(bp: Bp): string {
  if (!Number.isSafeInteger(bp)) throw new RangeError("basis points must be an integer");
  const whole = Math.trunc(bp / 100);
  const fraction = Math.abs(bp % 100);
  if (fraction === 0) return `${whole}%`;
  const decimals = String(fraction).padStart(2, "0").replace(/0$/, "");
  return `${bp < 0 && whole === 0 ? "-" : ""}${whole}.${decimals}%`;
}

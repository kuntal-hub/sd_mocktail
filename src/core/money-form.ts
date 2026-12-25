import { z } from "zod";
import { isPaise, type Paise } from "./money";
import { PAYMENT_METHODS } from "./payment-methods";

/** Parts of every form in which the owner records money that moved. */

/** What the money field gives back: paise, or null while it is empty or not a valid amount. */
export const amountInput = z
  .number({ error: "validation.money" })
  .nullable()
  .transform((paise, ctx): Paise => {
    if (paise !== null && isPaise(paise) && paise > 0) return paise;
    ctx.addIssue({ code: "custom", message: paise === 0 ? "money.errors.zero" : "validation.money" });
    return z.NEVER;
  });

export const paymentMethodInput = z.enum(PAYMENT_METHODS, { error: "validation.required" });

/**
 * Names one submission of a form, so a double tap or a repeated request records the money once
 * (IMP-15). Not `crypto.randomUUID`, which browsers offer only on https.
 */
export const requestKey = z.string().regex(/^[a-f0-9]{32}$/, "validation.invalid");

export function newRequestKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

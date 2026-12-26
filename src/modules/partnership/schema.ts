import { z } from "zod";
import { areValidShares, parsePercent } from "@/core/finance";
import { amountInput, paymentMethodInput } from "@/core/money-form";
import {
  emptyableText,
  localDate,
  objectIdString,
  optionalEmail,
  optionalPhoneIN,
  recordId,
  requiredText,
  version,
} from "@/core/validation";

export const partnerForm = z.object({
  id: recordId,
  name: requiredText(100),
  phone: optionalPhoneIN,
  email: optionalEmail,
  joinedOn: localDate,
  active: z.boolean(),
  notes: emptyableText(2000),
  version,
});
export type PartnerInput = z.output<typeof partnerForm>;

const money = {
  date: localDate,
  method: paymentMethodInput,
  ref: emptyableText(100),
  notes: emptyableText(500),
};

export const ledgerForm = z.object({
  partnerId: objectIdString,
  type: z.enum(["contribution", "withdrawal"]),
  amount: amountInput,
  ...money,
});
export type LedgerInput = z.output<typeof ledgerForm>;

export const settlementForm = z.object({
  partnerId: objectIdString,
  /** The balance the owner was looking at; a changed one is refused. */
  balancePaise: z.number().int(),
  ...money,
});
export type SettlementInput = z.output<typeof settlementForm>;

export const voidForm = z.object({ id: objectIdString, reason: requiredText(500) });
export type VoidInput = z.output<typeof voidForm>;

/** A partner left empty is not part of the agreement; it comes out as null. */
const percentInput = z.string().transform((value, ctx) => {
  if (value.trim() === "") return null;
  const bp = parsePercent(value);
  if (bp !== null) return bp;
  ctx.addIssue({ code: "custom", message: "money.errors.percent" });
  return z.NEVER;
});

export const agreementForm = z
  .object({
    effectiveFrom: localDate,
    shares: z.array(z.object({ partnerId: objectIdString, percent: percentInput })).max(50),
    note: emptyableText(500),
  })
  .transform(({ shares, ...rest }, ctx) => {
    const list = shares.flatMap(({ partnerId, percent }) => (percent === null ? [] : [{ partnerId, percentBp: percent }]));
    if (areValidShares(list)) return { ...rest, shares: list };
    const repeated = new Set(list.map((s) => s.partnerId)).size !== list.length;
    ctx.addIssue({
      code: "custom",
      message: repeated ? "money.errors.samePartner" : "money.errors.sharesNotWhole",
      path: ["shares"],
    });
    return z.NEVER;
  });
export type AgreementInput = z.output<typeof agreementForm>;

export const distributionForm = z
  .object({ from: localDate, to: localDate, amount: amountInput })
  .refine((v) => v.from <= v.to, { message: "money.errors.periodOrder", path: ["to"] });
export type DistributionInput = z.output<typeof distributionForm>;

/** `exceedsConfirmed`: the owner has read that this is more than the profit not shared out yet. */
export const confirmDistributionForm = z.object({ id: objectIdString, exceedsConfirmed: z.boolean() });

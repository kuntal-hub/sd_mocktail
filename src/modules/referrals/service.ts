import { randomInt } from "node:crypto";
import type { Types } from "mongoose";
import { AppError, notFound } from "@/core/errors";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { Booking } from "@/modules/bookings/model";
import { Customer } from "@/modules/customers/model";
import { CODE_LENGTH, CODE_LETTERS } from "./constants";
import { Referral } from "./model";
import { getReferralRules } from "./queries";

/* What a customer can do. Rewards are decided by the owner, in rewards.ts. */

type Me = BusinessContext & { customerId: Types.ObjectId };

const newCode = () => Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join("");

/** The customer's own code, made when they first ask for it. It never changes. */
export async function giveCode(me: Me): Promise<string> {
  if (!(await getReferralRules(me))) throw notFound();
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await Customer.updateOne({ _id: me.customerId, businessId: me.businessId, referralCode: { $exists: false } }, { $set: { referralCode: newCode() } });
      const row = await Customer.findOne({ _id: me.customerId, businessId: me.businessId }, { referralCode: 1 }).lean();
      if (row?.referralCode) return row.referralCode;
    } catch (error) {
      if ((error as { code?: unknown }).code !== 11000) throw error; // someone has this code: take another one
    }
  }
  throw new Error("no free referral code was found");
}

const refused = (key: string) => new AppError("VALIDATION", { fieldErrors: { code: `referral.errors.${key}` } });

/** A new customer says who told them about us. Once, and only before their first booking has a price. */
export async function enterCode(me: Me, code: string): Promise<void> {
  const rules = await getReferralRules(me);
  if (!rules) throw notFound();
  await withTransaction(async () => {
    // One after the other: a transaction cannot begin with several reads at once.
    const self = await scoped(Customer, me).findById(me.customerId);
    const friend = await scoped(Customer, me).findOne({ referralCode: code, anonymizedAt: null });
    const booked = await scoped(Booking, me).exists({ customerId: me.customerId, agreedPricePaise: { $ne: null } });
    if (!self) throw notFound();
    if (!friend) throw refused("unknown");
    // The same phone is the same person with a second account.
    if (friend._id.equals(self._id) || (self.phoneDigits && self.phoneDigits === friend.phoneDigits)) throw refused("own");
    if (booked) throw refused("onlyNew");
    if (self.referredByCode) throw refused("twice");
    await Customer.updateOne({ _id: self._id, businessId: me.businessId }, { $set: { referredByCode: code }, $inc: { version: 1 } });
    await Referral.create([
      { businessId: me.businessId, referrerCustomerId: friend._id, code, refereeCustomerId: self._id, rewardKind: rules.kind, rewardPaise: rules.rewardPaise },
    ]);
  });
}

/**
 * The record that paid a reward was made void, so the reward waits for a decision again. Called in the
 * transaction that voids it; for anything that is not a reward it does nothing.
 */
export async function reopenReward(ctx: BusinessContext, paidBy: { commissionId: Types.ObjectId } | { refundId: Types.ObjectId }): Promise<void> {
  await Referral.updateOne(
    { businessId: ctx.businessId, ...paidBy },
    { $set: { status: "pending", commissionId: null, refundId: null, decidedBy: null, decidedAt: null }, $inc: { version: 1 } },
  );
}

import type { Types } from "mongoose";
import { toLocalDate } from "@/core/dates";
import type { Paise } from "@/core/money";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { Booking } from "@/modules/bookings/model";
import { Settings } from "@/modules/business/model";
import { Customer } from "@/modules/customers/model";
import { openCustomerAccounts } from "@/modules/payments/due";
import type { RewardKind } from "./constants";
import { Referral, type ReferralDoc } from "./model";

/** The reward promised today, or null while referrals are off (which is how they start, ADM-05). */
export async function getReferralRules(ctx: BusinessContext): Promise<{ kind: RewardKind; rewardPaise: Paise } | null> {
  await connectDb();
  const row = await Settings.findOne({ businessId: ctx.businessId }, { referral: 1 }).lean();
  const referral = row?.referral;
  return referral?.enabled && referral.rewardPaise ? { kind: referral.rewardKind, rewardPaise: referral.rewardPaise } : null;
}

/** "waiting": the friend's event is not over; "checking": it is, and the owner has to decide. */
export type RewardState = "waiting" | "checking" | "approved" | "rejected";

const stateOf = (r: ReferralDoc, finished: ReadonlySet<string>): RewardState =>
  r.status !== "pending" ? r.status : finished.has(r.refereeCustomerId.toHexString()) ? "checking" : "waiting";

/** Which of these customers have had an event that is over. */
async function withFinishedEvent(ctx: BusinessContext, rows: ReferralDoc[]): Promise<Set<string>> {
  const done = await scoped(Booking, ctx).find({ customerId: { $in: rows.map((r) => r.refereeCustomerId) }, status: "COMPLETED" });
  return new Set(done.map((b) => b.customerId.toHexString()));
}

// --- For the customer: their own code and rewards, never who the friend is or what they booked ---

export interface MyReferrals {
  code: string | null;
  /** they can still say who told them about us */
  mayEnterCode: boolean;
  friends: { id: string; since: string; kind: RewardKind; rewardPaise: Paise; state: RewardState }[];
}

export async function getMyReferrals(me: BusinessContext & { customerId: Types.ObjectId }): Promise<MyReferrals> {
  await connectDb();
  const [self, rows, booked] = await Promise.all([
    scoped(Customer, me).findById(me.customerId),
    scoped(Referral, me).find({ referrerCustomerId: me.customerId }).sort({ createdAt: -1, _id: -1 }),
    scoped(Booking, me).exists({ customerId: me.customerId, agreedPricePaise: { $ne: null } }),
  ]);
  const finished = await withFinishedEvent(me, rows as ReferralDoc[]);
  return {
    code: self?.referralCode ?? null,
    mayEnterCode: !self?.referredByCode && !booked,
    friends: (rows as ReferralDoc[]).map((r) => ({
      id: r._id.toHexString(),
      since: toLocalDate(r.createdAt),
      kind: r.rewardKind,
      rewardPaise: r.rewardPaise!,
      state: stateOf(r, finished),
    })),
  };
}

// --- Owner only ---

export interface ReferralSettings {
  enabled: boolean;
  rewardKind: RewardKind;
  reward: Paise | null;
  version: number;
}
export async function getReferralSettings(owner: BusinessContext): Promise<ReferralSettings> {
  await connectDb();
  const row = await Settings.findOne({ businessId: owner.businessId }).lean();
  return { enabled: row?.referral?.enabled ?? false, rewardKind: row?.referral?.rewardKind ?? "discount", reward: row?.referral?.rewardPaise ?? null, version: row?.version ?? 0 };
}

export interface ReferralRow {
  id: string;
  version: number;
  since: string;
  referrer: { id: string; name: string };
  friend: { id: string; name: string };
  kind: RewardKind;
  rewardPaise: Paise;
  state: RewardState;
  rejectReason: string | null;
  /** open bookings of the referrer that can become cheaper by the whole reward */
  bookings: { id: string; label: string }[];
}

/** Rewards to decide come first, then the newest. */
export async function listReferrals(owner: BusinessContext): Promise<ReferralRow[]> {
  await connectDb();
  const rows = (await scoped(Referral, owner).find().sort({ createdAt: -1, _id: -1 })) as ReferralDoc[];
  const [finished, people, accounts] = await Promise.all([
    withFinishedEvent(owner, rows),
    scoped(Customer, owner, { includeArchived: true }).find({ _id: { $in: rows.flatMap((r) => [r.referrerCustomerId, r.refereeCustomerId]) } }),
    rows.some((r) => r.status === "pending" && r.rewardKind === "discount") ? openCustomerAccounts(owner, toLocalDate()) : [],
  ]);
  const name = new Map(people.map((p) => [p._id.toHexString(), p.name]));
  const person = (id: Types.ObjectId) => ({ id: id.toHexString(), name: name.get(id.toHexString()) ?? "" });
  return rows
    .map((r) => ({
      id: r._id.toHexString(),
      version: r.version,
      since: toLocalDate(r.createdAt),
      referrer: person(r.referrerCustomerId),
      friend: person(r.refereeCustomerId),
      kind: r.rewardKind,
      rewardPaise: r.rewardPaise!,
      state: stateOf(r, finished),
      rejectReason: r.rejectReason ?? null,
      bookings: accounts
        .filter((a) => a.customerId === r.referrerCustomerId.toHexString() && a.outstandingPaise >= r.rewardPaise!)
        .map((a) => ({ id: a.bookingId, label: [a.number, a.event.en].filter(Boolean).join(", ") })),
    }))
    .sort((a, b) => Number(b.state === "checking") - Number(a.state === "checking"));
}

/** For the dashboard: rewards whose friend had their event, waiting for a yes or no. */
export async function countRewardsToDecide(owner: BusinessContext): Promise<number> {
  await connectDb();
  const rows = (await scoped(Referral, owner).find({ status: "pending" })) as ReferralDoc[];
  const finished = await withFinishedEvent(owner, rows);
  return rows.filter((r) => stateOf(r, finished) === "checking").length;
}

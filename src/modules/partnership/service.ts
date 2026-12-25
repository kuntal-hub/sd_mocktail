import { Types } from "mongoose";
import { compareLocalDates, toLocalDate } from "@/core/dates";
import { AppError, conflict, notFound } from "@/core/errors";
import {
  agreementForPeriod,
  allocate,
  ENTRY_DIRECTION,
  exceedsUndistributed,
  type LedgerDirection,
  type PartnerEntryType,
  partnerTotals,
  settlementFor,
  undistributedProfit,
} from "@/core/finance";
import type { Paise } from "@/core/money";
import type { PaymentMethod } from "@/core/payment-methods";
import type { BusinessContext } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { updateVersioned } from "@/lib/db/versioned";
import { cleanText } from "@/lib/sanitize";
import { netProfitFor } from "@/modules/reports/queries";
import { recordAudit, runIdempotent } from "@/modules/system/service";
import {
  Partner,
  PartnerLedgerEntry,
  type PartnerLedgerDoc,
  PartnerShareAgreement,
  ProfitDistribution,
} from "./model";
import type {
  AgreementInput,
  DistributionInput,
  LedgerInput,
  PartnerInput,
  SettlementInput,
  VoidInput,
} from "./schema";

type Owner = BusinessContext & { userId: Types.ObjectId };

const fieldError = (field: string, messageKey: string) =>
  new AppError("VALIDATION", { fieldErrors: { [field]: messageKey } });
const moneyError = (name: string, values?: Record<string, string>) =>
  new AppError("VALIDATION", { messageKey: `money.errors.${name}`, ...(values ? { values } : {}) });

/** Money that has not moved yet cannot be recorded. */
export function refuseFutureDate(date: string, field = "date"): void {
  if (compareLocalDates(date, toLocalDate()) > 0) throw fieldError(field, "money.errors.futureDate");
}

const orNull = (text: string, options?: Parameters<typeof cleanText>[1]) => cleanText(text, options) || null;

// ---------------------------------------------------------------------------------------------
// Partners (PTR-01)
// ---------------------------------------------------------------------------------------------

export async function savePartner(owner: Owner, input: PartnerInput): Promise<string> {
  const fields = {
    name: cleanText(input.name),
    phone: input.phone || null,
    email: input.email || null,
    joinedOn: input.joinedOn,
    active: input.active,
    notes: orNull(input.notes, { multiline: true }),
  };
  return withTransaction(async () => {
    let id: Types.ObjectId;
    if (input.id) {
      id = new Types.ObjectId(input.id);
      await updateVersioned(Partner, owner, id, input.version, { $set: fields });
    } else {
      const [created] = await Partner.create([{ businessId: owner.businessId, createdBy: owner.userId, ...fields }]);
      if (!created) throw new Error("partner was not created");
      id = created._id;
    }
    // The log says that it happened; names and phone numbers stay out of it (D-097).
    await audit(owner, "settings", input.id ? "partner.changed" : "partner.added", id, { active: input.active });
    return id.toHexString();
  });
}

// ---------------------------------------------------------------------------------------------
// Share agreements (PTR-03)
// ---------------------------------------------------------------------------------------------

export async function addAgreement(owner: Owner, input: AgreementInput): Promise<string> {
  const shares = input.shares.map((s) => ({ partnerId: new Types.ObjectId(s.partnerId), percentBp: s.percentBp }));
  return withTransaction(async () => {
    const known = await Partner.countDocuments({
      businessId: owner.businessId,
      _id: { $in: shares.map((s) => s.partnerId) },
      active: true,
      archivedAt: null,
    });
    if (known !== shares.length) throw fieldError("shares", "money.errors.partnerNotActive");
    const taken = await PartnerShareAgreement.exists({
      businessId: owner.businessId,
      effectiveFrom: input.effectiveFrom,
      status: "active",
    });
    if (taken) throw fieldError("effectiveFrom", "money.errors.dateTaken");
    const [created] = await PartnerShareAgreement.create([
      {
        businessId: owner.businessId,
        createdBy: owner.userId,
        effectiveFrom: input.effectiveFrom,
        shares,
        note: orNull(input.note),
      },
    ]);
    if (!created) throw new Error("agreement was not created");
    await audit(owner, "settings", "partner_shares.added", created._id, { startsOn: input.effectiveFrom });
    return created._id.toHexString();
  });
}

/** Distributions made with this agreement keep the shares they used. */
export async function voidAgreement(owner: Owner, input: VoidInput): Promise<void> {
  await withTransaction(async () => {
    const id = new Types.ObjectId(input.id);
    const result = await PartnerShareAgreement.updateOne(
      { _id: id, businessId: owner.businessId, status: "active" },
      { $set: voided(owner, input.reason), $inc: { version: 1 } },
    );
    if (result.matchedCount === 0) await refuseMissingOrVoid(PartnerShareAgreement.exists({ _id: id, businessId: owner.businessId }));
    await audit(owner, "void", "partner_shares.voided", id, { reason: cleanText(input.reason) });
  });
}

// ---------------------------------------------------------------------------------------------
// The ledger (PTR-02, PTR-05). Never revenue, never an expense, never a vendor payment.
// ---------------------------------------------------------------------------------------------

export async function addLedgerEntry(owner: Owner, key: string, input: LedgerInput): Promise<void> {
  refuseFutureDate(input.date);
  const partnerId = new Types.ObjectId(input.partnerId);
  await withTransaction(() =>
    runIdempotent(owner, { scope: "partner_ledger", key, userId: owner.userId }, async () => {
      // A partner who left can still take money out, but not put new money in.
      await lockLedger(owner, partnerId, { activeOnly: input.type === "contribution" });
      const id = await writeEntry(owner, {
        partnerId,
        type: input.type,
        direction: ENTRY_DIRECTION[input.type],
        amountPaise: input.amount,
        date: input.date,
        method: input.method,
        ref: orNull(input.ref),
        notes: orNull(input.notes),
      });
      return id.toHexString();
    }),
  );
}

/** Brings a partner's balance to zero, in either direction. */
export async function settlePartner(owner: Owner, input: SettlementInput): Promise<void> {
  refuseFutureDate(input.date);
  const partnerId = new Types.ObjectId(input.partnerId);
  await withTransaction(async () => {
    await lockLedger(owner, partnerId);
    const entries = await PartnerLedgerEntry.find({ businessId: owner.businessId, partnerId }).lean();
    const { balancePaise } = partnerTotals(entries);
    if (balancePaise !== input.balancePaise) throw new AppError("CONFLICT", { messageKey: "money.errors.balanceChanged" });
    const settlement = settlementFor(balancePaise);
    if (!settlement) throw moneyError("nothingToSettle");
    await writeEntry(owner, {
      partnerId,
      type: "settlement",
      ...settlement,
      date: input.date,
      method: input.method,
      ref: orNull(input.ref),
      notes: orNull(input.notes),
    });
  });
}

export async function voidLedgerEntry(owner: Owner, input: VoidInput): Promise<void> {
  const id = new Types.ObjectId(input.id);
  await withTransaction(async () => {
    const entry = await PartnerLedgerEntry.findOne({ _id: id, businessId: owner.businessId }).lean();
    if (!entry) throw notFound();
    if (entry.type === "expense_paid_personally") throw moneyError("voidExpenseInstead");
    if (entry.type === "distribution") throw moneyError("voidDistributionInstead");
    if (entry.status === "void") throw moneyError("alreadyVoid");
    await voidEntries(owner, [entry], input.reason);
  });
}

/**
 * A partner paid a business expense from their own pocket: the expense is recorded once, and the
 * partner is credited once. Call inside the transaction that saves the payment.
 */
export async function creditExpensePayment(
  owner: Owner,
  payment: {
    partnerId: Types.ObjectId;
    expenseId: Types.ObjectId;
    expenseNumber: string;
    amountPaise: Paise;
    date: string;
    method: PaymentMethod;
  },
): Promise<void> {
  await lockLedger(owner, payment.partnerId, { activeOnly: true });
  await writeEntry(owner, {
    partnerId: payment.partnerId,
    type: "expense_paid_personally",
    direction: ENTRY_DIRECTION.expense_paid_personally,
    amountPaise: payment.amountPaise,
    date: payment.date,
    method: payment.method,
    ref: payment.expenseNumber,
    notes: null,
    expenseId: payment.expenseId,
  });
}

/** Call inside the transaction that voids the expense. */
export async function voidExpenseCredits(owner: Owner, expenseId: Types.ObjectId, reason: string): Promise<void> {
  const entries = await PartnerLedgerEntry.find({ businessId: owner.businessId, expenseId, status: "active" }).lean();
  await voidEntries(owner, entries, reason);
}

/**
 * Every change to a partner's ledger also touches the partner, so two changes at the same moment
 * cannot both work from the same balance: the database lets one go first and runs the other again.
 */
async function lockLedger(owner: Owner, partnerId: Types.ObjectId, options: { activeOnly?: boolean } = {}): Promise<void> {
  const partner = await Partner.findOneAndUpdate(
    { _id: partnerId, businessId: owner.businessId, archivedAt: null },
    { $inc: { ledgerChanges: 1 } },
    { returnDocument: "after" },
  ).lean();
  if (!partner) throw notFound();
  if (options.activeOnly && !partner.active) throw fieldError("partnerId", "money.errors.partnerNotActive");
}

interface NewEntry {
  partnerId: Types.ObjectId;
  type: PartnerEntryType;
  direction: LedgerDirection;
  amountPaise: Paise;
  date: string;
  method: PaymentMethod | null;
  ref: string | null;
  notes: string | null;
  expenseId?: Types.ObjectId;
  distributionId?: Types.ObjectId;
}

async function writeEntry(owner: Owner, entry: NewEntry): Promise<Types.ObjectId> {
  const [created] = await PartnerLedgerEntry.create([
    { businessId: owner.businessId, createdBy: owner.userId, ...entry },
  ]);
  if (!created) throw new Error("ledger entry was not created");
  await audit(owner, "payment", `partner_ledger.${entry.type}`, entry.partnerId, {
    amountPaise: entry.amountPaise,
    date: entry.date,
  });
  return created._id;
}

async function voidEntries(owner: Owner, entries: PartnerLedgerDoc[], reason: string): Promise<void> {
  for (const entry of entries) {
    await lockLedger(owner, entry.partnerId);
    await PartnerLedgerEntry.updateOne(
      { _id: entry._id, status: "active" },
      { $set: voided(owner, reason), $inc: { version: 1 } },
    );
    await audit(owner, "void", `partner_ledger.${entry.type}_voided`, entry.partnerId, {
      amountPaise: entry.amountPaise,
      date: entry.date,
      reason: cleanText(reason),
    });
  }
}

// ---------------------------------------------------------------------------------------------
// Profit distribution (PTR-04, PTR-06). No screen offers this until bookings feed the profit.
// ---------------------------------------------------------------------------------------------

export interface DistributionFigures {
  netProfitPaise: Paise;
  undistributedPaise: Paise;
  /** The amount is more than the profit not shared out yet: needs an explicit yes. */
  exceedsUndistributed: boolean;
  agreementId: string;
  allocations: { partnerId: string; percentBp: number; amountPaise: Paise }[];
}

/** What sharing out this amount would mean, from today's figures. Saves nothing. */
export async function previewDistribution(ctx: BusinessContext, input: DistributionInput): Promise<DistributionFigures> {
  refuseFutureDate(input.to, "to");
  const period = { from: input.from, to: input.to };
  const agreements = await PartnerShareAgreement.find({ businessId: ctx.businessId, status: "active" }).lean();
  const found = agreementForPeriod(agreements, period);
  if ("problem" in found) {
    throw found.problem === "none" ? moneyError("sharesMissing") : moneyError("sharesChanged", { date: found.on });
  }
  const [{ netProfitPaise }, toDate, earlier] = await Promise.all([
    netProfitFor(ctx, period),
    netProfitFor(ctx, { from: null, to: toLocalDate() }),
    ProfitDistribution.find({ businessId: ctx.businessId, status: "confirmed" }).lean(),
  ]);
  const undistributedPaise = undistributedProfit(toDate.netProfitPaise, earlier);
  return {
    netProfitPaise,
    undistributedPaise,
    exceedsUndistributed: exceedsUndistributed(input.amount, undistributedPaise),
    agreementId: found.agreement._id.toHexString(),
    allocations: allocate(
      input.amount,
      found.agreement.shares.map((s) => ({ partnerId: s.partnerId.toHexString(), percentBp: s.percentBp })),
    ),
  };
}

/** Saves the figures as a draft that waits for confirmation. No partner gets anything yet. */
export async function prepareDistribution(owner: Owner, input: DistributionInput): Promise<string> {
  return withTransaction(async () => {
    const figures = await previewDistribution(owner, input);
    const [created] = await ProfitDistribution.create([
      {
        businessId: owner.businessId,
        createdBy: owner.userId,
        periodFrom: input.from,
        periodTo: input.to,
        netProfitPaise: figures.netProfitPaise,
        undistributedBeforePaise: figures.undistributedPaise,
        amountPaise: input.amount,
        agreementId: new Types.ObjectId(figures.agreementId),
        allocations: figures.allocations.map((a) => ({ ...a, partnerId: new Types.ObjectId(a.partnerId) })),
      },
    ]);
    if (!created) throw new Error("distribution was not created");
    await audit(owner, "payment", "profit_distribution.prepared", created._id, { amountPaise: input.amount });
    return created._id.toHexString();
  });
}

/**
 * Credits each partner's share. The figures are worked out again first: if anything changed since the
 * draft, the owner must look at the new ones. Net profit itself never changes (PTR-05).
 */
export async function confirmDistribution(
  owner: Owner,
  input: { id: string; exceedsConfirmed: boolean },
): Promise<void> {
  const id = new Types.ObjectId(input.id);
  await withTransaction(async () => {
    const draft = await ProfitDistribution.findOne({ _id: id, businessId: owner.businessId }).lean();
    if (!draft) throw notFound();
    if (draft.status !== "draft") throw new AppError("ILLEGAL_TRANSITION");
    // Taken before the figures are read, so two confirmations at once cannot both use the same profit.
    for (const a of draft.allocations) await lockLedger(owner, a.partnerId);
    const now = await previewDistribution(owner, { from: draft.periodFrom, to: draft.periodTo, amount: draft.amountPaise });
    const same =
      now.netProfitPaise === draft.netProfitPaise &&
      now.undistributedPaise === draft.undistributedBeforePaise &&
      now.agreementId === draft.agreementId.toHexString();
    if (!same) throw new AppError("CONFLICT", { messageKey: "money.errors.figuresChanged" });
    if (now.exceedsUndistributed && !input.exceedsConfirmed) throw moneyError("moreThanProfit");

    const result = await ProfitDistribution.updateOne(
      { _id: id, status: "draft" },
      {
        $set: {
          status: "confirmed",
          confirmedAt: new Date(),
          confirmedBy: owner.userId,
          exceedsUndistributedAcknowledged: now.exceedsUndistributed,
        },
        $inc: { version: 1 },
      },
    );
    if (result.matchedCount === 0) throw conflict();
    for (const { partnerId, amountPaise } of draft.allocations) {
      if (amountPaise === 0) continue;
      await writeEntry(owner, {
        partnerId,
        type: "distribution",
        direction: ENTRY_DIRECTION.distribution,
        amountPaise,
        date: toLocalDate(),
        method: null,
        ref: null,
        notes: null,
        distributionId: id,
      });
    }
    await audit(owner, "approval", "profit_distribution.confirmed", id, {
      amountPaise: draft.amountPaise,
      moreThanProfit: now.exceedsUndistributed,
    });
  });
}

/** Discards a draft, or voids a confirmed distribution together with every partner's credit. */
export async function voidDistribution(owner: Owner, input: VoidInput): Promise<void> {
  const id = new Types.ObjectId(input.id);
  await withTransaction(async () => {
    const before = await ProfitDistribution.findOneAndUpdate(
      { _id: id, businessId: owner.businessId, status: { $ne: "void" } },
      { $set: voided(owner, input.reason), $inc: { version: 1 } },
      { returnDocument: "before" },
    ).lean();
    if (!before) return refuseMissingOrVoid(ProfitDistribution.exists({ _id: id, businessId: owner.businessId }));
    const entries = await PartnerLedgerEntry.find({
      businessId: owner.businessId,
      distributionId: id,
      status: "active",
    }).lean();
    await voidEntries(owner, entries, input.reason);
    await audit(owner, "void", "profit_distribution.voided", id, {
      amountPaise: before.amountPaise,
      reason: cleanText(input.reason),
    });
  });
}

// ---------------------------------------------------------------------------------------------

const voided = (owner: Owner, reason: string) => ({
  status: "void" as const,
  voidReason: cleanText(reason, { maxLength: 500 }),
  voidedAt: new Date(),
  voidedBy: owner.userId,
});

async function refuseMissingOrVoid(exists: PromiseLike<unknown>): Promise<never> {
  throw (await exists) ? moneyError("alreadyVoid") : notFound();
}

async function audit(
  owner: Owner,
  category: "settings" | "payment" | "void" | "approval",
  action: string,
  id: Types.ObjectId,
  after: Record<string, unknown>,
): Promise<void> {
  await recordAudit(owner, {
    actorUserId: owner.userId,
    actorRole: "owner",
    category,
    action,
    entity: "partnership",
    entityId: id.toHexString(),
    after,
  });
}

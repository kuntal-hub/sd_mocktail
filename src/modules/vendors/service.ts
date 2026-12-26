import { Types } from "mongoose";
import { addDays, type LocalDate, toLocalDate } from "@/core/dates";
import { AppError, conflict, notFound } from "@/core/errors";
import { type DocumentKind, MAX_VENDOR_DOCUMENTS } from "@/core/media";
import { type ServiceKey, VENDOR_TRANSITIONS, type VendorStatus } from "@/core/service-types";
import {
  CALENDAR_DAYS_AHEAD,
  datesBetween,
  type DayClash,
  dayClash,
  LIVE_RATE_STATUSES,
  MAX_PORTFOLIO_PHOTOS,
  MAX_VENDOR_RATES,
  PHOTO_TRANSITIONS,
  type PhotoStatus,
} from "@/core/vendor-work";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { cleanText, digitsOnly, searchKey } from "@/lib/sanitize";
import { finishUpload, type MediaOwner, removeAsset } from "@/modules/media/service";
import { notify, sendQueuedEmails } from "@/modules/notifications/service";
import { ServiceZone } from "@/modules/pricing/model";
import { recordAudit } from "@/modules/system/service";
import { Vendor, VendorAvailability, VendorPortfolioItem, VendorRateCard } from "./model";
import type {
  AreasForm,
  DaysForm,
  PhotoDecision,
  PhotoForm,
  RateDecision,
  RateForm,
  ServicesDecision,
  VendorDecision,
  VendorDetails,
  VendorRecordInput,
} from "./schema";

export interface RegisteredVendor {
  userId: Types.ObjectId;
  businessName: string;
  contactPerson: string;
  email: string;
  phone: string;
  serviceKeys: ServiceKey[];
  areaNotes: string;
}

/**
 * Gives a newly registered vendor their profile, always `pending`: only the owner approves (VEN-01).
 * A vendor record the owner already added with this email is linked and keeps the owner's status.
 * Call inside withTransaction() with the user creation.
 */
export async function createOrLinkVendor(
  ctx: BusinessContext,
  person: RegisteredVendor,
): Promise<{ vendorId: Types.ObjectId; linked: boolean; status: VendorStatus }> {
  const details = {
    userId: person.userId,
    businessName: person.businessName,
    businessNameLower: searchKey(person.businessName),
    contactPerson: person.contactPerson,
    phone: person.phone,
    phoneDigits: digitsOnly(person.phone),
    serviceKeys: person.serviceKeys,
    areaNotes: person.areaNotes,
  };
  const linked = await Vendor.findOneAndUpdate(
    { businessId: ctx.businessId, email: person.email, userId: null, archivedAt: null },
    { $set: details, $inc: { version: 1 } },
    { returnDocument: "after", sort: { createdAt: 1 }, runValidators: true },
  ).lean();
  if (linked) return { vendorId: linked._id, linked: true, status: linked.status };

  const [created] = await Vendor.create([
    {
      businessId: ctx.businessId,
      createdBy: person.userId,
      ...details,
      email: person.email,
      status: "pending",
      statusChangedAt: new Date(),
    },
  ]);
  if (!created) throw new Error("vendor was not created");
  return { vendorId: created._id, linked: false, status: "pending" };
}

/** What a vendor may change without asking. Name of the business and services need the owner (VEN-04). */
export async function updateVendorDetails(
  ctx: BusinessContext,
  vendorId: Types.ObjectId,
  input: VendorDetails,
): Promise<void> {
  const result = await Vendor.updateOne(
    { _id: vendorId, businessId: ctx.businessId, version: input.version },
    {
      $set: {
        contactPerson: cleanText(input.contactPerson),
        phone: input.phone,
        phoneDigits: digitsOnly(input.phone),
        areaNotes: cleanText(input.areaNotes),
      },
      $inc: { version: 1 },
    },
    { runValidators: true },
  );
  if (result.matchedCount === 0) throw conflict();
}

type VendorSelf = BusinessContext & { userId: Types.ObjectId; vendorId: Types.ObjectId };
const asOwnerOfFiles = (self: VendorSelf): MediaOwner => ({ ...self, ownerKind: "vendor", ownerId: self.vendorId });

/** Checks the uploaded file and adds it to the vendor's private documents (VEN-02). */
export async function addVendorDocument(self: VendorSelf, kind: DocumentKind, assetId: Types.ObjectId): Promise<void> {
  const asset = await finishUpload(asOwnerOfFiles(self), assetId, "vendor_document");
  const result = await Vendor.updateOne(
    {
      _id: self.vendorId,
      businessId: self.businessId,
      [`documents.${MAX_VENDOR_DOCUMENTS - 1}`]: { $exists: false },
    },
    { $push: { documents: { mediaAssetId: asset._id, kind, uploadedAt: new Date() } }, $inc: { version: 1 } },
    { runValidators: true },
  );
  if (result.modifiedCount === 0) {
    await removeAsset(asOwnerOfFiles(self), assetId);
    throw new AppError("QUOTA_EXCEEDED", { messageKey: "vendor.documents.full" });
  }
  await auditDocument(self, "vendor.document_added", kind);
}

/** The vendor's own papers really are deleted when they remove them; the audit log keeps that it happened. */
export async function removeVendorDocument(self: VendorSelf, assetId: Types.ObjectId): Promise<void> {
  const before = await Vendor.findOneAndUpdate(
    { _id: self.vendorId, businessId: self.businessId, "documents.mediaAssetId": assetId },
    { $pull: { documents: { mediaAssetId: assetId } }, $inc: { version: 1 } },
    { returnDocument: "before" },
  ).lean();
  if (!before) throw notFound();
  await removeAsset(asOwnerOfFiles(self), assetId);
  const kind = before.documents.find((d) => d.mediaAssetId.equals(assetId))?.kind ?? "other";
  await auditDocument(self, "vendor.document_removed", kind);
}

async function auditDocument(self: VendorSelf, action: string, kind: DocumentKind): Promise<void> {
  await recordAudit(self, {
    actorUserId: self.userId,
    actorRole: "vendor",
    category: "status",
    action,
    entity: "vendor",
    entityId: self.vendorId.toHexString(),
    after: { kind },
  });
}

/** Only zones that exist; one the owner has closed in the meantime is left out. */
async function knownZones(ctx: BusinessContext, ids: string[]): Promise<Types.ObjectId[]> {
  if (ids.length === 0) return [];
  const zones = await scoped(ServiceZone, ctx).find({ _id: { $in: ids }, active: true });
  return zones.map((z) => z._id);
}

/** The areas alone, for the vendor's own page about them. */
export async function updateVendorAreas(self: VendorSelf, input: AreasForm): Promise<void> {
  const result = await Vendor.updateOne(
    { _id: self.vendorId, businessId: self.businessId, version: input.version },
    {
      $set: { areaNotes: cleanText(input.areaNotes, { multiline: true, maxLength: 500 }), zoneIds: await knownZones(self, input.zoneIds) },
      $inc: { version: 1 },
    },
    { runValidators: true },
  );
  if (result.matchedCount === 0) throw conflict();
}

// ---------------------------------------------------------------------------------------------
// Rate card and services: the vendor asks, the owner decides (VEN-04). Never a customer price.
// ---------------------------------------------------------------------------------------------

const ownerLink = (vendorId: Types.ObjectId) => `/admin/vendors/${vendorId.toHexString()}`;

/** Tells the owner once for each batch: not again while something of the same kind already waits. */
async function tellOwner(
  self: VendorSelf,
  type: "ratesSent" | "servicesSent" | "photosSent",
  business: string,
  alreadyWaiting: boolean,
): Promise<Types.ObjectId[]> {
  if (alreadyWaiting) return [];
  return notify(self, type, { to: "owner", params: { business }, link: ownerLink(self.vendorId) });
}

async function ownVendor(self: VendorSelf) {
  const vendor = await Vendor.findOne({ _id: self.vendorId, businessId: self.businessId }).lean();
  if (!vendor) throw notFound();
  return vendor;
}

/** A new rate, or a change of an approved one. Both wait for the owner; an approved rate stays in force. */
export async function submitRate(self: VendorSelf, input: RateForm): Promise<string> {
  const mine = { businessId: self.businessId, vendorId: self.vendorId };
  const supersedesId = input.supersedesId ? new Types.ObjectId(input.supersedesId) : null;
  const { id, emails } = await withTransaction(async () => {
    const vendor = await ownVendor(self);
    if (!vendor.serviceKeys.includes(input.serviceKey)) {
      throw new AppError("VALIDATION", { fieldErrors: { serviceKey: "vendor.rates.notYourService" } });
    }
    if (supersedesId) {
      const current = await VendorRateCard.exists({ ...mine, _id: supersedesId, status: "approved" });
      if (!current) throw notFound();
      const waiting = await VendorRateCard.exists({ ...mine, supersedesId, status: "pending" });
      if (waiting) throw new AppError("DUPLICATE", { messageKey: "vendor.rates.changeWaiting" });
    } else if ((await VendorRateCard.countDocuments({ ...mine, status: { $in: LIVE_RATE_STATUSES } })) >= MAX_VENDOR_RATES) {
      throw new AppError("QUOTA_EXCEEDED", { messageKey: "vendor.rates.full" });
    }
    const alreadyWaiting = Boolean(await VendorRateCard.exists({ ...mine, status: "pending" }));
    const [rate] = await VendorRateCard.create([
      {
        ...mine,
        createdBy: self.userId,
        serviceKey: input.serviceKey,
        title: cleanText(input.title, { maxLength: 100 }),
        unit: input.unit,
        ratePaise: input.ratePaise,
        notes: cleanText(input.notes, { multiline: true, maxLength: 500 }),
        supersedesId,
      },
    ]);
    if (!rate) throw new Error("rate was not created");
    return {
      id: rate._id.toHexString(),
      emails: await tellOwner(self, "ratesSent", vendor.businessName, alreadyWaiting),
    };
  });
  await sendQueuedEmails(self, emails);
  return id;
}

/** Takes back a rate that waits, or clears away one that was not approved. */
export async function withdrawRate(self: VendorSelf, id: Types.ObjectId): Promise<void> {
  const result = await VendorRateCard.updateOne(
    { _id: id, businessId: self.businessId, vendorId: self.vendorId, status: { $in: ["pending", "rejected"] } },
    { $set: { status: "withdrawn" }, $inc: { version: 1 } },
  );
  if (result.matchedCount === 0) throw notFound();
}

const reasonFor = (input: { to: "approved" | "rejected"; reason: string }): string | null => {
  if (input.to === "approved") return null;
  const reason = cleanText(input.reason, { maxLength: 500 });
  if (!reason) throw new AppError("VALIDATION", { fieldErrors: { reason: "validation.required" } });
  return reason;
};

export async function decideRate(owner: OwnerContext, input: RateDecision): Promise<void> {
  const reason = reasonFor(input);
  const emails = await withTransaction(async () => {
    const rate = await VendorRateCard.findOneAndUpdate(
      { _id: new Types.ObjectId(input.id), businessId: owner.businessId, status: "pending" },
      {
        $set: { status: input.to, reason, reviewedBy: owner.userId, reviewedAt: new Date() },
        $inc: { version: 1 },
      },
      { returnDocument: "after" },
    ).lean();
    if (!rate) throw new AppError("ILLEGAL_TRANSITION");
    if (input.to === "approved" && rate.supersedesId) {
      await VendorRateCard.updateOne(
        { _id: rate.supersedesId, businessId: owner.businessId, vendorId: rate.vendorId, status: "approved" },
        { $set: { status: "replaced" }, $inc: { version: 1 } },
      );
    }
    await recordAudit(owner, {
      actorUserId: owner.userId,
      actorRole: "owner",
      category: "approval",
      action: `vendor.rate_${input.to}`,
      entity: "vendorRateCard",
      entityId: input.id,
      after: { status: input.to, reason, ratePaise: rate.ratePaise },
    });
    const to = await vendorLogin(owner, rate.vendorId);
    if (!to) return [];
    return input.to === "approved"
      ? notify(owner, "rateApproved", { to: to.userId, params: { rate: rate.title }, link: "/vendor/services" })
      : notify(owner, "rateRejected", {
          to: to.userId,
          params: { rate: rate.title, reason: reason ?? "" },
          link: "/vendor/services",
        });
  });
  await sendQueuedEmails(owner, emails);
}

/** The vendor's login and name, or null for one the owner added who never registered. */
async function vendorLogin(ctx: BusinessContext, vendorId: Types.ObjectId) {
  const vendor = await Vendor.findOne({ _id: vendorId, businessId: ctx.businessId }).lean();
  return vendor?.userId ? { userId: vendor.userId, business: vendor.businessName } : null;
}

/** Asks for another set of services. A new request takes the place of one that still waits. */
export async function requestServices(self: VendorSelf, serviceKeys: ServiceKey[]): Promise<void> {
  const wanted = [...new Set(serviceKeys)];
  const emails = await withTransaction(async () => {
    const vendor = await ownVendor(self);
    const same = wanted.length === vendor.serviceKeys.length && wanted.every((k) => vendor.serviceKeys.includes(k));
    if (same) throw new AppError("VALIDATION", { messageKey: "vendor.services.same" });
    await Vendor.updateOne(
      { _id: self.vendorId, businessId: self.businessId },
      {
        $set: { serviceRequest: { serviceKeys: wanted, status: "pending", requestedAt: new Date(), reason: null } },
        $inc: { version: 1 },
      },
      { runValidators: true },
    );
    const waiting = vendor.serviceRequest?.status === "pending";
    return tellOwner(self, "servicesSent", vendor.businessName, waiting);
  });
  await sendQueuedEmails(self, emails);
}

export async function withdrawServicesRequest(self: VendorSelf): Promise<void> {
  const result = await Vendor.updateOne(
    { _id: self.vendorId, businessId: self.businessId, serviceRequest: { $ne: null } },
    { $set: { serviceRequest: null }, $inc: { version: 1 } },
  );
  if (result.matchedCount === 0) throw notFound();
}

export async function decideServices(owner: OwnerContext, input: ServicesDecision): Promise<void> {
  const reason = reasonFor(input);
  const vendorId = new Types.ObjectId(input.vendorId);
  const emails = await withTransaction(async () => {
    const waiting = {
      _id: vendorId,
      businessId: owner.businessId,
      "serviceRequest.status": "pending" as const,
      "serviceRequest.requestedAt": new Date(input.requestedAt),
    };
    const vendor = await Vendor.findOne(waiting).lean();
    if (!vendor?.serviceRequest) throw new AppError("ILLEGAL_TRANSITION");
    const { serviceKeys } = vendor.serviceRequest;
    const changed = await Vendor.updateOne(
      waiting,
      input.to === "approved"
        ? { $set: { serviceKeys, serviceRequest: null }, $inc: { version: 1 } }
        : { $set: { "serviceRequest.status": "rejected", "serviceRequest.reason": reason }, $inc: { version: 1 } },
      { runValidators: true },
    );
    if (changed.matchedCount === 0) throw new AppError("ILLEGAL_TRANSITION");
    await recordAudit(owner, {
      actorUserId: owner.userId,
      actorRole: "owner",
      category: "approval",
      action: `vendor.services_${input.to}`,
      entity: "vendor",
      entityId: input.vendorId,
      before: { serviceKeys: vendor.serviceKeys },
      after: { serviceKeys: input.to === "approved" ? serviceKeys : vendor.serviceKeys, reason },
    });
    if (!vendor.userId) return [];
    const business = vendor.businessName;
    return input.to === "approved"
      ? notify(owner, "servicesApproved", { to: vendor.userId, params: { business }, link: "/vendor/services" })
      : notify(owner, "servicesRejected", {
          to: vendor.userId,
          params: { business, reason: reason ?? "" },
          link: "/vendor/services",
        });
  });
  await sendQueuedEmails(owner, emails);
}

// ---------------------------------------------------------------------------------------------
// Photos of past work (VEN-06)
// ---------------------------------------------------------------------------------------------

/** Checks the uploaded photo and puts it up for approval. It stays private until then. */
export async function addPortfolioPhoto(self: VendorSelf, input: PhotoForm): Promise<void> {
  const mine = { businessId: self.businessId, vendorId: self.vendorId, archivedAt: null };
  const files = asOwnerOfFiles(self);
  const asset = await finishUpload(files, new Types.ObjectId(input.assetId), "vendor_portfolio");
  try {
    const emails = await withTransaction(async () => {
      const vendor = await ownVendor(self);
      if (!vendor.serviceKeys.includes(input.serviceKey)) {
        throw new AppError("VALIDATION", { messageKey: "vendor.rates.notYourService" });
      }
      if ((await VendorPortfolioItem.countDocuments(mine)) >= MAX_PORTFOLIO_PHOTOS) {
        throw new AppError("QUOTA_EXCEEDED", { messageKey: "vendor.portfolio.full" });
      }
      const alreadyWaiting = Boolean(await VendorPortfolioItem.exists({ ...mine, status: "pending" }));
      await VendorPortfolioItem.create([
        {
          businessId: self.businessId,
          vendorId: self.vendorId,
          createdBy: self.userId,
          mediaAssetId: asset._id,
          serviceKey: input.serviceKey,
          caption: { en: cleanText(input.captionEn), bn: cleanText(input.captionBn) },
        },
      ]);
      return tellOwner(self, "photosSent", vendor.businessName, alreadyWaiting);
    });
    await sendQueuedEmails(self, emails);
  } catch (error) {
    await removeAsset(files, asset._id);
    throw error;
  }
}

/** The vendor's photo is theirs: removing it takes it off the website and deletes the file. */
export async function removePortfolioPhoto(self: VendorSelf, id: Types.ObjectId): Promise<void> {
  const item = await VendorPortfolioItem.findOneAndUpdate(
    { _id: id, businessId: self.businessId, vendorId: self.vendorId, archivedAt: null },
    { $set: { archivedAt: new Date() }, $inc: { version: 1 } },
  ).lean();
  if (!item) throw notFound();
  await removeAsset(asOwnerOfFiles(self), item.mediaAssetId);
}

export async function decidePhoto(owner: OwnerContext, input: PhotoDecision): Promise<void> {
  const allowed: readonly PhotoStatus[] = PHOTO_TRANSITIONS[input.from];
  if (!allowed.includes(input.to)) throw new AppError("ILLEGAL_TRANSITION");
  const reason = reasonFor(input);
  const emails = await withTransaction(async () => {
    const item = await VendorPortfolioItem.findOneAndUpdate(
      { _id: new Types.ObjectId(input.id), businessId: owner.businessId, status: input.from, archivedAt: null },
      {
        $set: { status: input.to, reason, reviewedBy: owner.userId, reviewedAt: new Date() },
        $inc: { version: 1 },
      },
      { returnDocument: "after" },
    ).lean();
    if (!item) throw new AppError("ILLEGAL_TRANSITION");
    await recordAudit(owner, {
      actorUserId: owner.userId,
      actorRole: "owner",
      category: "approval",
      action: `vendor.photo_${input.to}`,
      entity: "vendorPortfolioItem",
      entityId: input.id,
      before: { status: input.from },
      after: { status: input.to, reason },
    });
    const to = await vendorLogin(owner, item.vendorId);
    if (!to) return [];
    const { business } = to;
    return input.to === "approved"
      ? notify(owner, "photoApproved", { to: to.userId, params: { business }, link: "/vendor/portfolio" })
      : notify(owner, "photoRejected", {
          to: to.userId,
          params: { business, reason: reason ?? "" },
          link: "/vendor/portfolio",
        });
  });
  await sendQueuedEmails(owner, emails);
}

// ---------------------------------------------------------------------------------------------
// Calendar (VEN-05)
// ---------------------------------------------------------------------------------------------

/**
 * The vendor marks days, or takes their mark away (`state` null). Work from us stays on a day whatever
 * they mark; the days where that matters are returned, so the page can say so.
 */
export async function setAvailability(self: VendorSelf, input: DaysForm): Promise<{ daysWithWork: LocalDate[] }> {
  const today = toLocalDate();
  if (input.from < today) throw new AppError("VALIDATION", { messageKey: "vendor.calendar.past" });
  if (input.to > addDays(today, CALENDAR_DAYS_AHEAD)) {
    throw new AppError("VALIDATION", { messageKey: "vendor.calendar.tooFar" });
  }
  return withTransaction(async () => {
    const dates = datesBetween(input.from, input.to);
    await VendorAvailability.bulkWrite(
      dates.map((date) => ({
        updateOne: {
          filter: { businessId: self.businessId, vendorId: self.vendorId, date },
          update: { $set: { manualState: input.state }, $setOnInsert: { createdBy: self.userId } },
          // Taking a mark away from an unmarked day needs no row.
          upsert: input.state !== null,
        },
      })),
    );
    if (input.state !== "blocked" && input.state !== "available") return { daysWithWork: [] };
    const withWork = await VendorAvailability.find({
      businessId: self.businessId,
      vendorId: self.vendorId,
      date: { $in: dates },
      "assignmentIds.0": { $exists: true },
    })
      .sort({ date: 1 })
      .lean();
    return { daysWithWork: withWork.map((row) => row.date) };
  });
}

/**
 * For the assignments of Phase 7: marks the days of one assignment as busy, inside the caller's
 * transaction. Returns the days that need a second look; it never refuses, the owner decides (VEN-05).
 * Calling it again with other dates moves the assignment.
 */
export async function markAssignmentDays(
  ctx: BusinessContext,
  work: { vendorId: Types.ObjectId; assignmentId: Types.ObjectId; dates: readonly LocalDate[] },
): Promise<DayClash[]> {
  const { vendorId, assignmentId } = work;
  const dates = [...new Set(work.dates)].sort();
  if (!(await Vendor.exists({ _id: vendorId, businessId: ctx.businessId }))) throw notFound();
  const mine = { businessId: ctx.businessId, vendorId };
  await VendorAvailability.updateMany(
    { ...mine, assignmentIds: assignmentId, date: { $nin: dates } },
    { $pull: { assignmentIds: assignmentId } },
  );
  if (dates.length === 0) return [];
  const before = await VendorAvailability.find({ ...mine, date: { $in: dates } }).sort({ date: 1 }).lean();
  await VendorAvailability.bulkWrite(
    dates.map((date) => ({
      updateOne: {
        // Only the fields of the unique index, or two first pieces of work on one day can fail as a duplicate:
        // MongoDB repeats such an upsert by itself only then.
        filter: { vendorId, date },
        update: { $addToSet: { assignmentIds: assignmentId }, $setOnInsert: { businessId: ctx.businessId } },
        upsert: true,
      },
    })),
  );
  return before.flatMap((row) => {
    const others = row.assignmentIds.filter((id) => !id.equals(assignmentId));
    return dayClash({ date: row.date, manualState: row.manualState, assignmentIds: others }) ?? [];
  });
}

/** The work was rejected or cancelled: its days go back to what the vendor had said. */
export async function releaseAssignmentDays(ctx: BusinessContext, assignmentId: Types.ObjectId): Promise<void> {
  await VendorAvailability.updateMany(
    { businessId: ctx.businessId, assignmentIds: assignmentId },
    { $pull: { assignmentIds: assignmentId } },
  );
}

type OwnerContext = BusinessContext & { userId: Types.ObjectId };

/** The owner adds or changes a vendor. One they add themselves is approved from the start (VEN-01). */
export async function saveVendorRecord(
  owner: OwnerContext,
  input: VendorRecordInput,
): Promise<{ id: Types.ObjectId; userId: Types.ObjectId | null }> {
  const businessName = cleanText(input.businessName);
  const fields = {
    businessName,
    businessNameLower: searchKey(businessName),
    contactPerson: cleanText(input.contactPerson),
    phone: input.phone,
    phoneDigits: digitsOnly(input.phone),
    serviceKeys: input.serviceKeys,
    areaNotes: cleanText(input.areaNotes),
    ownerNotes: cleanText(input.ownerNotes, { multiline: true, maxLength: 5000 }) || null,
  };
  if (!input.id) {
    await refuseTakenEmail(owner, input.email, null);
    const [created] = await Vendor.create([
      {
        businessId: owner.businessId,
        createdBy: owner.userId,
        ...fields,
        email: input.email || null,
        status: "approved",
        statusChangedAt: new Date(),
        statusChangedBy: owner.userId,
      },
    ]);
    if (!created) throw new Error("vendor was not created");
    return { id: created._id, userId: null };
  }
  const id = new Types.ObjectId(input.id);
  const before = await Vendor.findOne({ _id: id, businessId: owner.businessId }).lean();
  if (!before) throw notFound();
  const email = before.userId ? before.email : input.email || null;
  if (email !== before.email) await refuseTakenEmail(owner, input.email, id);
  const result = await Vendor.updateOne(
    { _id: id, businessId: owner.businessId, version: input.version },
    { $set: { ...fields, email }, $inc: { version: 1 } },
    { runValidators: true },
  );
  if (result.matchedCount === 0) throw conflict();
  return { id, userId: before.userId ?? null };
}

async function refuseTakenEmail(ctx: BusinessContext, email: string, except: Types.ObjectId | null): Promise<void> {
  if (!email) return;
  const taken = await Vendor.exists({
    businessId: ctx.businessId,
    email,
    archivedAt: null,
    ...(except ? { _id: { $ne: except } } : {}),
  });
  if (taken) throw new AppError("VALIDATION", { fieldErrors: { email: "validation.emailTaken" } });
}

/** Approve, reject, suspend or reactivate (VEN-01). The vendor is told only once it is really saved. */
export async function decideVendor(owner: OwnerContext, input: VendorDecision): Promise<void> {
  const allowed: readonly VendorStatus[] = VENDOR_TRANSITIONS[input.from];
  if (!allowed.includes(input.to)) throw new AppError("ILLEGAL_TRANSITION");
  const reason = input.to === "approved" ? null : cleanText(input.reason, { maxLength: 500 });
  if (reason === "") throw new AppError("VALIDATION", { fieldErrors: { reason: "validation.required" } });
  const id = new Types.ObjectId(input.id);

  const emails = await withTransaction(async () => {
    const vendor = await Vendor.findOneAndUpdate(
      { _id: id, businessId: owner.businessId, status: input.from },
      {
        $set: {
          status: input.to,
          statusReason: reason,
          statusChangedAt: new Date(),
          statusChangedBy: owner.userId,
        },
        $inc: { version: 1 },
      },
      { returnDocument: "after" },
    ).lean();
    if (!vendor) throw new AppError("ILLEGAL_TRANSITION");
    await recordAudit(owner, {
      actorUserId: owner.userId,
      actorRole: "owner",
      category: "approval",
      action: `vendor.${input.to}`,
      entity: "vendor",
      entityId: input.id,
      before: { status: input.from },
      after: { status: input.to, reason },
    });
    if (!vendor.userId) return [];
    const business = vendor.businessName;
    return input.to === "approved"
      ? notify(owner, "vendorApproved", { to: vendor.userId, params: { business }, link: "/vendor" })
      : notify(owner, input.to === "rejected" ? "vendorRejected" : "vendorSuspended", {
          to: vendor.userId,
          params: { business, reason: reason ?? "" },
          link: "/vendor",
        });
  });
  await sendQueuedEmails(owner, emails);
}

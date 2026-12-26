import type { Types } from "mongoose";
import { limits } from "@/config/limits";
import { runAfterResponse } from "@/lib/background";
import type { BusinessContext } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { getEmailProvider } from "@/lib/email";
import { getEnv } from "@/lib/env";
import type { Locale } from "@/lib/i18n/routing";
import { getTranslator } from "@/lib/i18n/translator";
import { AppError, notFound } from "@/core/errors";
import { NOTIFICATIONS, type NotificationParams, type NotificationType, isNotificationType } from "@/core/notifications";
import type { Role } from "@/core/permissions";
import { cleanText } from "@/lib/sanitize";
import { brandName, getBrand } from "@/modules/business/queries";
import { findCustomerEmailOff } from "@/modules/customers/queries";
import { recordAudit } from "@/modules/system/service";
import { findOwnerRecipient, findRecipient } from "@/modules/users/queries";
import { type EmailContent, renderEmailHtml, renderEmailText } from "./email-layout";
import { EmailLog, type EmailLogDoc, Notification, NotificationTemplate, ReminderKey } from "./model";
import { getTemplate, renderNotification } from "./queries";
import type { TemplateInput } from "./schema";

/** Account emails. They cannot be switched off: people need them to get in (CUS-01, CUS-02, SEC-05). */
export type AccountEmailType =
  | "verifyEmail"
  | "signInCode"
  | "resetCode"
  | "accountExists"
  | "passwordChanged"
  /** to somebody who may have no account yet (§14.11) */
  | "familyInvite";

export interface AccountEmail {
  type: AccountEmailType;
  to: string;
  locale: Locale;
  name?: string;
  code?: string;
  /** Words the text needs, and where its button leads. The address is never kept in the log. */
  values?: Record<string, string>;
  url?: string;
}

async function buildAccountEmail(ctx: BusinessContext, email: AccountEmail): Promise<{ subject: string; content: EmailContent }> {
  const t = await getTranslator(email.locale, "email");
  const minutes = String(limits.otp.expiresInSeconds / 60);
  const { appUrl } = getEnv();
  const content: EmailContent = {
    lang: email.locale,
    brand: brandName(await getBrand(ctx), email.locale),
    heading: t(`${email.type}.heading`, email.values),
    paragraphs: [t(`${email.type}.body`, { minutes, ...email.values })],
    footer: t(email.code ? "footerCode" : "footer"),
  };
  if (email.name) content.paragraphs.unshift(t("greeting", { name: email.name }));
  if (email.code) content.code = email.code;
  if (email.type === "accountExists") {
    content.action = { label: t("accountExists.action"), url: `${appUrl}/${email.locale}/login` };
  }
  if (email.url) content.action = { label: t("open"), url: email.url };
  return { subject: t(`${email.type}.subject`, email.values), content };
}

/** Sends one logged email. A failure is recorded, never thrown: it must not break the caller (D-065). */
async function deliver(
  logId: Types.ObjectId,
  to: string,
  subject: string,
  content: EmailContent,
): Promise<void> {
  try {
    const provider = getEmailProvider();
    const { providerId } = await provider.send({
      to,
      subject,
      text: renderEmailText(content),
      html: renderEmailHtml(content),
    });
    await EmailLog.updateOne(
      { _id: logId },
      {
        $set: {
          status: provider.name === "console" ? "logged" : "sent",
          sentAt: new Date(),
          providerMessageId: providerId,
          lastError: null,
        },
        $inc: { attempts: 1 },
      },
    );
  } catch (error) {
    const reason = error instanceof Error ? error.message : "unknown error";
    console.error(`email ${logId.toHexString()} failed: ${reason}`);
    await EmailLog.updateOne(
      { _id: logId },
      { $set: { status: "failed", lastError: reason.slice(0, 500) }, $inc: { attempts: 1 } },
    );
  }
}

/**
 * Sends an account email after the response has gone out, so the time a request takes never shows
 * whether an address has an account (SEC-05).
 */
export async function sendAccountEmail(ctx: BusinessContext, email: AccountEmail): Promise<void> {
  await runAfterResponse(async () => {
    const { subject, content } = await buildAccountEmail(ctx, email);
    const [row] = await EmailLog.create([
      { businessId: ctx.businessId, to: email.to, type: email.type, locale: email.locale, subject: subject.slice(0, 300) },
    ]);
    if (row) await deliver(row._id, email.to, subject, content);
  });
}

// ---------------------------------------------------------------------------------------------
// Notifications (§17.1, §17.2)
// ---------------------------------------------------------------------------------------------

export interface NotifyInput {
  to: "owner" | Types.ObjectId;
  /** The values, or how to word them in the reader's language (dates, names of events). */
  params: NotificationParams | ((locale: Locale) => NotificationParams);
  /** A path without the language, e.g. "/vendor" or "/admin/vendors/…". */
  link: string;
}

/**
 * Records a notification and, when its email is on, a queued email. Call it inside the transaction
 * of the change it reports, and pass the returned ids to sendQueuedEmails() after the commit, so a
 * rolled-back change never notifies anyone and a failed email never breaks the change (D-065).
 */
export async function notify(
  ctx: BusinessContext,
  type: NotificationType,
  input: NotifyInput,
): Promise<Types.ObjectId[]> {
  const person = input.to === "owner" ? await findOwnerRecipient(ctx) : await findRecipient(ctx, input.to);
  const readBy = NOTIFICATIONS[type].to as Role;
  if (!person || person.role !== readBy) return [];
  const params = typeof input.params === "function" ? input.params(person.locale) : input.params;
  const template = await getTemplate(ctx, type);
  if (template.inApp) {
    await Notification.create([
      { businessId: ctx.businessId, recipientUserId: person.id, type, params, link: input.link },
    ]);
  }
  if (!template.email) return [];
  if (person.role === "customer") {
    const off = await findCustomerEmailOff(ctx, person.id);
    if (off.includes(NOTIFICATIONS[type].group)) return [];
  }
  const { title } = await renderNotification(ctx, type, params, person.locale);
  const [row] = await EmailLog.create([
    {
      businessId: ctx.businessId,
      to: person.email,
      toName: person.name,
      type,
      locale: person.locale,
      subject: title.slice(0, 300),
      params,
      link: input.link,
    },
  ]);
  return row ? [row._id] : [];
}

/** Sends queued notification emails after the response. Call it once the transaction has committed. */
export async function sendQueuedEmails(ctx: BusinessContext, ids: Types.ObjectId[]): Promise<void> {
  if (ids.length === 0) return;
  await runAfterResponse(async () => {
    for (const id of ids) {
      const row = await EmailLog.findOne({ _id: id, businessId: ctx.businessId }).lean();
      if (row) await deliverNotificationEmail(ctx, row);
    }
  });
}

async function deliverNotificationEmail(ctx: BusinessContext, row: EmailLogDoc): Promise<void> {
  if (!isNotificationType(row.type) || !row.params) return;
  const role: Role = NOTIFICATIONS[row.type].to;
  const { title, body } = await renderNotification(ctx, row.type, row.params as NotificationParams, row.locale);
  const t = await getTranslator(row.locale, "email");
  const content: EmailContent = {
    lang: row.locale,
    brand: brandName(await getBrand(ctx), row.locale),
    heading: title,
    paragraphs: [...(row.toName ? [t("greeting", { name: row.toName })] : []), body],
    footer: t("footer"),
  };
  if (row.link) {
    const base = role === "owner" ? "" : `/${row.locale}`;
    content.action = { label: t("open"), url: `${getEnv().appUrl}${base}${row.link}` };
  }
  await deliver(row._id, row.to, title, content);
}

const RETRY_DAYS = 3;
const MAX_ATTEMPTS = 4;

/**
 * For the daily job: tries notification emails again that failed in the last days, and those a
 * restart left waiting. Codes are never kept, so account emails are not among them.
 */
export async function retryFailedEmails(ctx: BusinessContext, now = new Date()): Promise<number> {
  const rows = await EmailLog.find({
    businessId: ctx.businessId,
    params: { $ne: null },
    attempts: { $lt: MAX_ATTEMPTS },
    createdAt: { $gte: new Date(now.getTime() - RETRY_DAYS * 86_400_000) },
    $or: [{ status: "failed" }, { status: "queued", createdAt: { $lt: new Date(now.getTime() - 3_600_000) } }],
  })
    .sort({ createdAt: 1 })
    .limit(50)
    .lean();
  for (const row of rows) await deliverNotificationEmail(ctx, row);
  return rows.length;
}

/**
 * Sends a reminder once, whoever runs the job and however often: its key is written in the same
 * transaction as the messages (§17.4). Returns false when it was sent before.
 */
export async function remindOnce(ctx: BusinessContext, key: string, send: () => Promise<Types.ObjectId[]>): Promise<boolean> {
  const full = `${ctx.businessId.toHexString()}:${key}`;
  try {
    const emails = await withTransaction(async () => {
      if (await ReminderKey.exists({ key: full })) return null;
      await ReminderKey.create([{ key: full, sentAt: new Date() }]);
      return send();
    });
    if (!emails) return false;
    await sendQueuedEmails(ctx, emails);
    return true;
  } catch (error) {
    if ((error as { code?: unknown }).code === 11000) return false; // another run was a moment faster
    throw error;
  }
}

export type ResendOutcome = "sent" | "logged" | "failed";

/** The owner sends a notification email again. Codes are not kept, so those cannot be resent. */
export async function resendEmail(
  ctx: BusinessContext & { userId: Types.ObjectId },
  id: Types.ObjectId,
): Promise<ResendOutcome> {
  const row = await EmailLog.findOne({ _id: id, businessId: ctx.businessId }).lean();
  if (!row) throw notFound();
  if (!isNotificationType(row.type) || !row.params) throw new AppError("ILLEGAL_TRANSITION");
  await deliverNotificationEmail(ctx, row);
  await recordAudit(ctx, {
    actorUserId: ctx.userId,
    actorRole: "owner",
    category: "settings",
    action: "email.resent",
    entity: "emailLog",
    entityId: id.toHexString(),
  });
  const after = await EmailLog.findById(id, { status: 1 }).lean();
  return after?.status === "sent" || after?.status === "logged" ? after.status : "failed";
}

/** Marks one of the person's own notifications, or all of them, as read. */
export async function markNotificationsRead(
  ctx: BusinessContext & { userId: Types.ObjectId },
  id: Types.ObjectId | "all",
): Promise<void> {
  await Notification.updateMany(
    { recipientUserId: ctx.userId, readAt: null, ...(id === "all" ? {} : { _id: id }) },
    { $set: { readAt: new Date() } },
  );
}

/** The owner's channels and wording for one type (ADM-03). */
export async function saveTemplate(
  ctx: BusinessContext & { userId: Types.ObjectId },
  input: TemplateInput,
): Promise<void> {
  const before = await getTemplate(ctx, input.type);
  const after = {
    inApp: input.inApp,
    email: input.email,
    title: { en: cleanText(input.titleEn), bn: cleanText(input.titleBn) },
    body: { en: cleanText(input.bodyEn), bn: cleanText(input.bodyBn) },
  };
  await NotificationTemplate.updateOne(
    { businessId: ctx.businessId, type: input.type },
    { $set: after, $inc: { version: 1 } },
    { upsert: true, runValidators: true },
  );
  await recordAudit(ctx, {
    actorUserId: ctx.userId,
    actorRole: "owner",
    category: "settings",
    action: "notification_template.saved",
    entity: "notificationTemplate",
    entityId: input.type,
    before: { inApp: before.inApp, email: before.email, title: before.title, body: before.body },
    after,
  });
}

/** Part of deleting an account (SEC-12): their notifications and the log of emails sent to them. */
export async function forgetPerson(ctx: BusinessContext, userId: Types.ObjectId, email: string): Promise<void> {
  await Notification.deleteMany({ businessId: ctx.businessId, recipientUserId: userId });
  await EmailLog.deleteMany({ businessId: ctx.businessId, to: email });
}

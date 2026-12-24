import type { Types } from "mongoose";
import { limits } from "@/config/limits";
import {
  fillTemplate,
  isNotificationType,
  NOTIFICATION_TYPES,
  NOTIFICATIONS,
  type NotificationParams,
  type NotificationType,
} from "@/core/notifications";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { loadMessages } from "@/lib/i18n/messages";
import type { Locale } from "@/lib/i18n/routing";
import { EmailLog, type EmailLogDoc, Notification, NotificationTemplate } from "./model";

type Bilingual = { en: string; bn: string };

export interface TemplateSettings {
  inApp: boolean;
  email: boolean;
  /** The owner's own wording; empty means the standard wording. */
  title: Bilingual;
  body: Bilingual;
}

export async function getTemplate(ctx: BusinessContext, type: NotificationType): Promise<TemplateSettings> {
  await connectDb();
  const row = await scoped(NotificationTemplate, ctx).findOne({ type });
  const text = (value?: { en?: string | null; bn?: string | null } | null): Bilingual => ({
    en: value?.en ?? "",
    bn: value?.bn ?? "",
  });
  return {
    inApp: row?.inApp ?? true,
    email: row?.email ?? NOTIFICATIONS[type].email,
    title: text(row?.title),
    body: text(row?.body),
  };
}

export async function standardWording(type: NotificationType, locale: Locale): Promise<{ title: string; body: string }> {
  const messages = await loadMessages(locale);
  return (messages.notifications.types as Record<string, { title: string; body: string }>)[type]!;
}

/** The text in the reader's language: the owner's wording if there is any, otherwise the standard one. */
export async function renderNotification(
  ctx: BusinessContext,
  type: NotificationType,
  params: NotificationParams,
  locale: Locale,
): Promise<{ title: string; body: string }> {
  const [own, standard] = await Promise.all([getTemplate(ctx, type), standardWording(type, locale)]);
  return {
    title: fillTemplate(own.title[locale] || standard.title, params),
    body: fillTemplate(own.body[locale] || standard.body, params),
  };
}

export interface TemplateRow extends TemplateSettings {
  type: NotificationType;
  standard: Record<Locale, { title: string; body: string }>;
}

/** Every notification with the owner's choices and the standard wording beside them. */
export async function listTemplates(ctx: BusinessContext): Promise<TemplateRow[]> {
  return Promise.all(
    NOTIFICATION_TYPES.map(async (type) => {
      const [own, en, bn] = await Promise.all([
        getTemplate(ctx, type),
        standardWording(type, "en"),
        standardWording(type, "bn"),
      ]);
      return { type, ...own, standard: { en, bn } };
    }),
  );
}

type Reader = BusinessContext & { userId: Types.ObjectId; locale: Locale };

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  link: string | null;
  at: string;
  read: boolean;
}

/** Only ever the signed-in person's own notifications. */
export async function listNotifications(
  reader: Reader,
  page: number,
): Promise<{ items: NotificationItem[]; totalPages: number; unread: number }> {
  await connectDb();
  const size = limits.pagination.defaultPageSize;
  const mine = scoped(Notification, reader);
  const [rows, total, unread] = await Promise.all([
    mine
      .find({ recipientUserId: reader.userId })
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * size)
      .limit(size),
    mine.countDocuments({ recipientUserId: reader.userId }),
    unreadCount(reader),
  ]);
  const items = await Promise.all(
    rows.map(async (row) => ({
      id: row._id.toHexString(),
      ...(await renderNotification(reader, row.type, row.params as NotificationParams, reader.locale)),
      link: row.link ?? null,
      at: row.createdAt.toISOString(),
      read: row.readAt !== null,
    })),
  );
  return { items, totalPages: Math.max(1, Math.ceil(total / size)), unread };
}

export async function unreadCount(reader: BusinessContext & { userId: Types.ObjectId }): Promise<number> {
  await connectDb();
  return scoped(Notification, reader).countDocuments({ recipientUserId: reader.userId, readAt: null });
}

export interface EmailLogItem {
  id: string;
  to: string;
  subject: string;
  status: EmailLogDoc["status"];
  at: Date;
  error: string | null;
  canResend: boolean;
}

/** The owner's list of recent emails. "sent" means our mail server took it, not that it arrived. */
export async function listEmails(
  ctx: BusinessContext,
  page: number,
  onlyFailed: boolean,
): Promise<{ items: EmailLogItem[]; totalPages: number }> {
  await connectDb();
  const size = limits.pagination.defaultPageSize;
  const where = onlyFailed ? { status: "failed" as const } : {};
  const log = scoped(EmailLog, ctx);
  const [rows, total] = await Promise.all([
    log.find(where).sort({ createdAt: -1 }).skip((page - 1) * size).limit(size),
    log.countDocuments(where),
  ]);
  return {
    items: rows.map((r) => ({
      id: r._id.toHexString(),
      to: r.to,
      subject: r.subject,
      status: r.status,
      at: r.createdAt,
      error: r.lastError ?? null,
      canResend: isNotificationType(r.type) && Boolean(r.params),
    })),
    totalPages: Math.max(1, Math.ceil(total / size)),
  };
}

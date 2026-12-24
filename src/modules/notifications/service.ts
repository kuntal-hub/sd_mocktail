import type { Types } from "mongoose";
import { limits } from "@/config/limits";
import { runAfterResponse } from "@/lib/background";
import type { BusinessContext } from "@/lib/db/scoped";
import { getEmailProvider } from "@/lib/email";
import { getEnv } from "@/lib/env";
import type { Locale } from "@/lib/i18n/routing";
import { getTranslator } from "@/lib/i18n/translator";
import { type EmailContent, renderEmailHtml, renderEmailText } from "./email-layout";
import { EmailLog } from "./model";

/** Account emails. They cannot be switched off: people need them to get in (CUS-01, CUS-02, SEC-05). */
export type AccountEmailType =
  | "verifyEmail"
  | "signInCode"
  | "resetCode"
  | "accountExists"
  | "passwordChanged";

export interface AccountEmail {
  type: AccountEmailType;
  to: string;
  locale: Locale;
  name?: string;
  code?: string;
}

async function buildAccountEmail(email: AccountEmail): Promise<{ subject: string; content: EmailContent }> {
  const t = await getTranslator(email.locale, "email");
  const minutes = String(limits.otp.expiresInSeconds / 60);
  const { appUrl } = getEnv();
  const content: EmailContent = {
    lang: email.locale,
    brand: t("brand"),
    heading: t(`${email.type}.heading`),
    paragraphs: [t(`${email.type}.body`, { minutes })],
    footer: t(email.code ? "footerCode" : "footer"),
  };
  if (email.name) content.paragraphs.unshift(t("greeting", { name: email.name }));
  if (email.code) content.code = email.code;
  if (email.type === "accountExists") {
    content.action = { label: t("accountExists.action"), url: `${appUrl}/${email.locale}/login` };
  }
  return { subject: t(`${email.type}.subject`), content };
}

/** Sends one logged email. A failure is recorded, never thrown: it must not break the caller (D-065). */
async function deliver(
  logId: Types.ObjectId,
  to: string,
  subject: string,
  content: EmailContent,
): Promise<void> {
  try {
    const { providerId } = await getEmailProvider().send({
      to,
      subject,
      text: renderEmailText(content),
      html: renderEmailHtml(content),
    });
    await EmailLog.updateOne(
      { _id: logId },
      {
        $set: { status: "sent", sentAt: new Date(), providerMessageId: providerId, lastError: null },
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
    const { subject, content } = await buildAccountEmail(email);
    const [row] = await EmailLog.create([
      { businessId: ctx.businessId, to: email.to, type: email.type, locale: email.locale, subject },
    ]);
    if (row) await deliver(row._id, email.to, subject, content);
  });
}

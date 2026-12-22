import type { Transporter } from "nodemailer";
import type { EmailMessage, EmailProvider, SendResult } from "./types";

export interface SmtpConfig {
  from: string;
  host: string;
  port: number;
  user: string;
  pass: string;
}

/** Nodemailer over SMTP, the default for production (Gmail app password or any SMTP host). */
export function createSmtpProvider(config: SmtpConfig): EmailProvider {
  let transport: Transporter | null = null;

  async function getTransport(): Promise<Transporter> {
    if (transport) return transport;
    const nodemailer = await import("nodemailer");
    transport = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.port === 465,
      auth: { user: config.user, pass: config.pass },
    });
    return transport;
  }

  return {
    name: "smtp",
    async send(message: EmailMessage): Promise<SendResult> {
      const t = await getTransport();
      const info = (await t.sendMail({
        from: config.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
        replyTo: message.replyTo,
      })) as { messageId?: string };
      return { providerId: info.messageId ?? null };
    },
  };
}

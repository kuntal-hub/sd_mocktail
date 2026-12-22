import type { EmailMessage, EmailProvider, SendResult } from "./types";

/** Resend, the optional alternative to SMTP (§17.2). */
export function createResendProvider(config: { from: string; apiKey: string }): EmailProvider {
  return {
    name: "resend",
    async send(message: EmailMessage): Promise<SendResult> {
      const { Resend } = await import("resend");
      const client = new Resend(config.apiKey);
      const { data, error } = await client.emails.send({
        from: config.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        ...(message.html ? { html: message.html } : {}),
        ...(message.replyTo ? { replyTo: message.replyTo } : {}),
      });
      if (error) throw new Error(`Resend refused the message: ${error.message}`);
      return { providerId: data?.id ?? null };
    },
  };
}

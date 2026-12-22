/** Email is sent through one interface so the provider can change by setting EMAIL_PROVIDER (§17.2). */
export interface EmailMessage {
  to: string;
  subject: string;
  /** Plain-text body; always present so every client can read it. */
  text: string;
  html?: string;
  replyTo?: string;
}

export interface SendResult {
  /** Provider message id when the provider returns one. Never treated as "delivered" (§0.4). */
  providerId: string | null;
}

export interface EmailProvider {
  readonly name: "console" | "smtp" | "resend";
  send(message: EmailMessage): Promise<SendResult>;
}

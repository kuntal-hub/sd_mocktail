import { type Env, getEnv } from "@/lib/env";
import { createConsoleProvider } from "./console";
import { createResendProvider } from "./resend";
import { createSmtpProvider } from "./smtp";
import type { EmailProvider } from "./types";

export type { EmailMessage, EmailProvider, SendResult } from "./types";

/** Builds the provider chosen by EMAIL_PROVIDER. Production never gets "console" (checked in env.ts). */
export function createEmailProvider(email: Env["email"]): EmailProvider {
  switch (email.provider) {
    case "smtp":
      return createSmtpProvider(email);
    case "resend":
      return createResendProvider(email);
    case "console":
      return createConsoleProvider(email.from);
  }
}

let provider: EmailProvider | null = null;

/**
 * The email provider for this process. Callers write an emailLog row inside their transaction and
 * send after commit, so a failed email never breaks the action that caused it (D-065, Phase 2).
 */
export function getEmailProvider(): EmailProvider {
  provider ??= createEmailProvider(getEnv().email);
  return provider;
}

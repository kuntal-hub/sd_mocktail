import type { EmailMessage, EmailProvider, SendResult } from "./types";

/**
 * Development email: prints the message (including any sign-in code) to the terminal instead of
 * sending it. Refused when APP_ENV=production (ENV-03).
 */
export function createConsoleProvider(
  from: string,
  write: (line: string) => void = (line) => console.info(line),
): EmailProvider {
  let counter = 0;
  return {
    name: "console",
    async send(message: EmailMessage): Promise<SendResult> {
      counter += 1;
      const id = `console-${Date.now()}-${counter}`;
      write(
        [
          "",
          "──────── email (console, not sent) ────────",
          `From:    ${from}`,
          `To:      ${message.to}`,
          `Subject: ${message.subject}`,
          "",
          message.text,
          "────────────────────────────────────────────",
        ].join("\n"),
      );
      return { providerId: id };
    },
  };
}

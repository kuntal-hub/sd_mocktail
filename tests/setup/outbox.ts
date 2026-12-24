import type { EmailMessage } from "@/lib/email";

/** Catches emails in tests instead of sending them. Kept free of other imports so mocks can load it. */
export const outbox: EmailMessage[] = [];

/** Tests act as if a mail account were set up; set `name` to "console" for the case without one. */
export const mailAccount: { name: "smtp" | "console" } = { name: "smtp" };

export const emailMock = {
  getEmailProvider: () => ({
    name: mailAccount.name,
    send: async (message: EmailMessage) => {
      outbox.push(message);
      return { providerId: "test" };
    },
  }),
};

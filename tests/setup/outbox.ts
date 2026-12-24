import type { EmailMessage } from "@/lib/email";

/** Catches emails in tests instead of sending them. Kept free of other imports so mocks can load it. */
export const outbox: EmailMessage[] = [];

export const emailMock = {
  getEmailProvider: () => ({
    name: "console" as const,
    send: async (message: EmailMessage) => {
      outbox.push(message);
      return { providerId: "test" };
    },
  }),
};

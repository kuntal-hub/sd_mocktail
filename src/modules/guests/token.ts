import { createHmac, randomBytes } from "node:crypto";
import { getEnv } from "@/lib/env";
import { hashShareToken } from "@/modules/shares/token";

/**
 * The private address of a guest, or of the reply link on an invitation. It is 256 bits made from a
 * secret of the server, so it can be shown to the host again, and a copy of the database opens nothing.
 */
export const replyToken = (kind: "guest" | "event", id: string, nonce: string): string =>
  createHmac("sha256", getEnv().authSecret).update(`rsvp:${kind}:${id}:${nonce}`).digest("base64url");

export function newReplyLink(kind: "guest" | "event", id: string): { nonce: string; tokenHash: string } {
  const nonce = randomBytes(12).toString("base64url");
  return { nonce, tokenHash: hashShareToken(replyToken(kind, id, nonce)) };
}

export const replyUrl = (locale: "en" | "bn", token: string): string => `${getEnv().appUrl}/${locale}/r/${token}`;
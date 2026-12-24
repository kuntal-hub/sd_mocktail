import { createHmac } from "node:crypto";
import { limits } from "@/config/limits";
import { AppError } from "@/core/errors";
import { getEnv } from "@/lib/env";
import { clearRateLimit, consumeRateLimit } from "@/modules/system/service";

/** Named limits from config/limits.ts, counted per IP address, email or user (SEC-04). */
export type RateLimitName = keyof typeof limits.rateLimits;
export type RateLimitSubject = "ip" | "email" | "user";

function keyFor(name: RateLimitName, subject: RateLimitSubject, value: string): string {
  const hash = createHmac("sha256", getEnv().authSecret)
    .update(`rate:${value.trim().toLowerCase()}`)
    .digest("hex")
    .slice(0, 32);
  return `${name}:${subject}:${hash}`;
}

/** Counts one attempt; throws RATE_LIMITED with the minutes to wait once the limit is passed. */
export async function enforceRateLimit(
  name: RateLimitName,
  subject: RateLimitSubject,
  value: string,
): Promise<void> {
  const decision = await consumeRateLimit(keyFor(name, subject, value), limits.rateLimits[name]);
  if (decision.allowed) return;
  throw new AppError("RATE_LIMITED", {
    messageKey: "errors.rateLimitedMinutes",
    values: { minutes: Math.ceil(decision.retryAfterSeconds / 60) },
  });
}

export async function resetRateLimit(
  name: RateLimitName,
  subject: RateLimitSubject,
  value: string,
): Promise<void> {
  await clearRateLimit(keyFor(name, subject, value));
}
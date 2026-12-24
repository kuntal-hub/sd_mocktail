import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppError } from "@/core/errors";
import { limits } from "@/config/limits";
import { enforceRateLimit } from "@/lib/rate-limit";
import { RateLimit } from "@/modules/system/model";
import { consumeRateLimit } from "@/modules/system/service";

/** SEC-04, D-066: one limiter in MongoDB, safe when many requests arrive at the same moment. */
const rule = { max: 3, windowSeconds: 60 };
const t0 = new Date("2026-12-24T10:00:00Z");
const after = (seconds: number) => new Date(t0.getTime() + seconds * 1000);

describe("rate limiter", () => {
  beforeAll(async () => {
    await RateLimit.init();
  });
  beforeEach(async () => {
    await RateLimit.deleteMany({});
  });

  it("allows up to the maximum, then refuses and says how long to wait", async () => {
    for (let i = 0; i < 3; i++) {
      expect(await consumeRateLimit("k", rule, after(i))).toEqual({ allowed: true, retryAfterSeconds: 0 });
    }
    expect(await consumeRateLimit("k", rule, after(10))).toEqual({ allowed: false, retryAfterSeconds: 50 });
  });

  it("does not extend the wait when someone keeps trying", async () => {
    for (let i = 0; i < 10; i++) await consumeRateLimit("k", rule, after(i));
    expect(await consumeRateLimit("k", rule, after(59))).toEqual({ allowed: false, retryAfterSeconds: 1 });
    expect((await consumeRateLimit("k", rule, after(60))).allowed).toBe(true);
  });

  it("starts a full new window after the old one ends", async () => {
    for (let i = 0; i < 4; i++) await consumeRateLimit("k", rule, t0);
    for (let i = 0; i < 3; i++) expect((await consumeRateLimit("k", rule, after(61))).allowed).toBe(true);
    expect((await consumeRateLimit("k", rule, after(61))).allowed).toBe(false);
  });

  it("counts each key separately", async () => {
    for (let i = 0; i < 4; i++) await consumeRateLimit("a", rule, t0);
    expect((await consumeRateLimit("b", rule, t0)).allowed).toBe(true);
  });

  it("lets exactly the maximum through when requests arrive together", async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => consumeRateLimit("burst", rule, t0)));
    expect(results.filter((r) => r.allowed)).toHaveLength(3);
  });

  it("throws RATE_LIMITED with whole minutes for the message", async () => {
    const { max } = limits.rateLimits.signIn;
    for (let i = 0; i < max; i++) await enforceRateLimit("signIn", "ip", "203.0.113.7");
    const error = await enforceRateLimit("signIn", "ip", "203.0.113.7").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe("RATE_LIMITED");
    expect((error as AppError).values?.minutes).toBe(15);
  });

  it("never stores the email or IP address in plain text", async () => {
    await enforceRateLimit("otpSend", "email", "someone@example.com");
    const rows = await RateLimit.find().lean();
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain("someone");
    expect(rows[0]?.key).toMatch(/^otpSend:email:[a-f0-9]{32}$/);
  });
});

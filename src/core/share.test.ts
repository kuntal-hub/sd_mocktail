import { describe, expect, it } from "vitest";
import { isRealVisit, shareState, whatsappShareLink } from "./share";

const headers = (values: Record<string, string>) => new Headers(values);
const CHROME = "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36";

describe("a shared link", () => {
  it("stops at its end date, to the second, and at once when it is stopped", () => {
    const expiresAt = new Date("2027-01-10T00:00:00Z");
    expect(shareState({ expiresAt }, new Date("2027-01-09T23:59:59Z"))).toBe("active");
    expect(shareState({ expiresAt }, expiresAt)).toBe("expired");
    expect(shareState({ expiresAt, revokedAt: new Date() }, new Date("2027-01-01"))).toBe("revoked");
  });

  it("puts any text safely into the WhatsApp address", () => {
    const text = "শুভ বিবাহ & more\nhttps://example.com/bn/r/abc?x=1#y";
    const url = new URL(whatsappShareLink(text));
    expect(url.host).toBe("wa.me");
    expect(url.searchParams.get("text")).toBe(text);
  });

  it("does not count previews, bots, or pages loaded ahead of time as opened (D-048)", () => {
    expect(isRealVisit(headers({ "user-agent": CHROME }))).toBe(true);
    for (const agent of ["WhatsApp/2.24", "facebookexternalhit/1.1", "TelegramBot (like TwitterBot)", "Googlebot/2.1", "Slackbot-LinkExpanding 1.0"]) {
      expect(isRealVisit(headers({ "user-agent": agent })), agent).toBe(false);
    }
    expect(isRealVisit(headers({ "user-agent": CHROME, "sec-purpose": "prefetch;prerender" }))).toBe(false);
    expect(isRealVisit(headers({ "user-agent": CHROME, purpose: "prefetch" }))).toBe(false);
    expect(isRealVisit(headers({}))).toBe(false);
  });
});

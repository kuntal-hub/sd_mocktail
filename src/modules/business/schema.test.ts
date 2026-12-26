import { describe, expect, it } from "vitest";
import { bookingSettings, businessProfile, WEEK } from "./schema";

const profile = {
  nameEn: "SD Mocktail",
  nameBn: "",
  phone: "",
  whatsapp: "",
  email: "",
  addressEn: "",
  addressBn: "",
  mapUrl: "",
  hours: WEEK.map((day) => ({ day, open: "", close: "", closed: false })),
  social: { facebook: "", instagram: "", youtube: "", x: "", linkedin: "" },
  upiId: "",
  upiName: "",
  version: 0,
};
const problems = (over: object) => {
  const result = businessProfile.safeParse({ ...profile, ...over });
  return result.success ? {} : Object.fromEntries(result.error.issues.map((i) => [i.path.join("."), i.message]));
};
const monday = (over: object) => ({
  hours: profile.hours.map((h, i) => (i === 0 ? { ...h, ...over } : h)),
});

describe("business profile", () => {
  it("needs only the name", () => {
    expect(problems({})).toEqual({});
    expect(problems({ nameEn: " " })).toEqual({ nameEn: "validation.required" });
  });

  it("stores phone numbers in one form", () => {
    expect(businessProfile.parse({ ...profile, phone: "098300 12345" }).phone).toBe("+919830012345");
    expect(problems({ whatsapp: "12345" })).toEqual({ whatsapp: "validation.phone" });
  });

  it("wants both times of a day, or none, or closed", () => {
    expect(problems(monday({ open: "10:00" }))).toEqual({ "hours.0.close": "validation.required" });
    expect(problems(monday({ close: "20:00" }))).toEqual({ "hours.0.open": "validation.required" });
    expect(problems(monday({ open: "10:00", close: "20:00" }))).toEqual({});
    expect(problems(monday({ closed: true, open: "10:00" }))).toEqual({});
    expect(problems(monday({ open: "25:00", close: "20:00" }))).toEqual({ "hours.0.open": "validation.time" });
  });

  it("accepts only https links that lead to the named site", () => {
    const social = (facebook: string) => problems({ social: { ...profile.social, facebook } });
    expect(social("https://www.facebook.com/sdmocktail")).toEqual({});
    for (const bad of [
      "facebook.com/sdmocktail",
      "http://facebook.com/x",
      "https://facebook.com.evil.example/x",
      "https://notfacebook.com/x",
      "https://facebook.com@evil.example/x",
      "javascript:alert(1)",
    ]) {
      expect(social(bad), bad).toEqual({ "social.facebook": "validation.link" });
    }
  });

  it("checks the UPI ID and asks for the name that belongs to it", () => {
    expect(problems({ upiId: "sdmocktail@okbank", upiName: "S Das" })).toEqual({});
    expect(problems({ upiId: "sdmocktail@okbank" })).toEqual({ upiName: "validation.required" });
    expect(problems({ upiId: "me@example.com", upiName: "S Das" })).toEqual({ upiId: "validation.upi" });
  });
});

describe("booking settings", () => {
  const settings = { quotationValidityDays: "7", defaultAdvancePercent: "30", balanceDueDays: "0", minNoticeDays: "3", maxEventsPerDay: "", termsEn: "", termsBn: "", cancellationTiers: [], vendorPhoneShareDefault: false, tastingCharge: null, tastingDeducted: true, ideasPerCustomer: "5", ideasPerDay: "100", version: 0 };
  it("turns the typed numbers into numbers; an empty limit means none", () => {
    expect(bookingSettings.parse(settings)).toMatchObject({ quotationValidityDays: 7, defaultAdvancePercent: 30, maxEventsPerDay: null, ideasPerCustomer: 5, ideasPerDay: 100 });
    expect(bookingSettings.parse({ ...settings, minNoticeDays: "0", maxEventsPerDay: "2" })).toMatchObject({ minNoticeDays: 0, maxEventsPerDay: 2 });
  });
  it.each([
    ["quotationValidityDays", "0"],
    ["quotationValidityDays", ""],
    ["defaultAdvancePercent", "101"],
    ["defaultAdvancePercent", "12.5"],
    ["balanceDueDays", ""],
    ["minNoticeDays", "-1"],
    ["maxEventsPerDay", "0"],
    ["maxEventsPerDay", "many"],
    ["ideasPerCustomer", ""],
    ["ideasPerDay", "-1"],
  ])("refuses %s = %j", (field, value) => {
    const result = bookingSettings.safeParse({ ...settings, [field]: value });
    expect(result.success).toBe(false);
    expect(result.error!.issues[0]!.path).toEqual([field]);
  });
});

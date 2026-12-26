import { describe, expect, it } from "vitest";
import { hasSessionCookie, isSavingPlan, landingPath, signInPathFor } from "./paths";

describe("where people land after signing in", () => {
  it("sends each role to its own area in its own language", () => {
    expect(landingPath("customer", "bn")).toBe("/bn/account");
    expect(landingPath("vendor", "en")).toBe("/en/vendor");
    expect(landingPath("owner", "bn")).toBe("/admin");
  });

  it("returns to the page they came from inside their own area", () => {
    expect(landingPath("customer", "en", "/bn/account/profile")).toBe("/bn/account/profile");
    expect(landingPath("owner", "en", "/admin/customers/65f")).toBe("/admin/customers/65f");
  });

  it("brings a customer back to the plan they were making, and nobody else", () => {
    for (const path of ["/bn/build/menu", "/en/build/package/classic", "/bn/build/event", "/en/build/service/lighting", `/en/build/catering/${"a".repeat(24)}`]) {
      expect(landingPath("customer", "en", path)).toBe(path);
      expect(landingPath("vendor", "en", path)).toBe("/en/vendor");
      expect(landingPath("owner", "en", path)).toBe("/admin");
    }
    expect(landingPath("customer", "en", "/en/build/other")).toBe("/en/account");
    expect(landingPath("customer", "en", "/en/build/menu?dishes=x")).toBe("/en/account");
  });

  it("ignores other sites, other areas and tricks", () => {
    const bad = [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "/en/account//evil.example",
      "/en/account/../../admin",
      "/admin",
      "/en/vendor",
      "/en/accounts",
      "/en/account?x=1",
      "javascript:alert(1)",
      ["/en/account"],
      undefined,
    ];
    for (const next of bad) expect(landingPath("customer", "en", next)).toBe("/en/account");
    expect(landingPath("owner", "en", "/admin/sign-in")).toBe("/admin");
  });
});

describe("which pages need a session", () => {
  it("sends each panel to its own sign-in page and remembers the address", () => {
    expect(signInPathFor("/admin")).toBe("/admin/sign-in");
    expect(signInPathFor("/admin/customers")).toBe("/admin/sign-in?next=%2Fadmin%2Fcustomers");
    expect(signInPathFor("/bn/account")).toBe("/bn/login?next=%2Fbn%2Faccount");
    expect(signInPathFor("/en/vendor/documents")).toBe("/en/vendor-login?next=%2Fen%2Fvendor%2Fdocuments");
  });

  it("asks for a session for a saved plan, not for a new one", () => {
    const id = "a".repeat(24);
    expect(signInPathFor(`/en/build/menu/${id}`)).toBe(`/en/login?next=%2Fen%2Fbuild%2Fmenu%2F${id}`);
    expect(signInPathFor(`/bn/build/package/draft/${id}`)).toBe(`/bn/login?next=%2Fbn%2Fbuild%2Fpackage%2Fdraft%2F${id}`);
    for (const kind of ["event", "service/draft"]) expect(signInPathFor(`/en/build/${kind}/${id}`)).toContain("/en/login?next=");
    for (const path of ["/en/build/menu", "/en/build/catering", "/en/build/package/classic", "/en/build/event", "/en/build/service/lighting"]) expect(signInPathFor(path)).toBeNull();
  });

  it("lets a builder hear that the session ended, and nothing else", () => {
    const id = "a".repeat(24);
    const action = new Headers({ "next-action": "x" });
    expect(isSavingPlan(`/en/build/event/${id}`, "POST", action)).toBe(true);
    expect(isSavingPlan(`/bn/account/budget/${id}`, "POST", action)).toBe(true);
    expect(isSavingPlan(`/en/build/event/${id}`, "GET", action)).toBe(false);
    expect(isSavingPlan(`/en/build/event/${id}`, "POST", new Headers())).toBe(false);
    for (const path of ["/en/account", "/admin/customers", "/en/vendor"]) expect(isSavingPlan(path, "POST", action)).toBe(false);
  });

  it("leaves public and sign-in pages alone", () => {
    for (const path of ["/", "/en", "/en/login", "/bn/vendor-login", "/en/vendor-register", "/admin/sign-in", "/admin/two-factor"]) {
      expect(signInPathFor(path), path).toBeNull();
    }
  });

  it("recognises the cookie on http and https", () => {
    expect(hasSessionCookie([{ name: "sd.session_token" }])).toBe(true);
    expect(hasSessionCookie([{ name: "__Secure-sd.session_token" }])).toBe(true);
    expect(hasSessionCookie([{ name: "NEXT_LOCALE" }])).toBe(false);
  });
});

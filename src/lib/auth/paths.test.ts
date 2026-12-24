import { describe, expect, it } from "vitest";
import { hasSessionCookie, landingPath, signInPathFor } from "./paths";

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

import { ownAddress, signInOwner } from "../helpers/accounts";
import { expect, test } from "../helpers/fixtures";

/** SEC-06. Pages working under this policy is proven by every other browser test: a blocked file or
 * script is a console error, and those fail the test. */
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "en-1440", "the same at every size");
});

test("every kind of address sends the security headers", async ({ request }) => {
  for (const path of ["/en", "/bn/login", "/admin/sign-in", "/api/health", "/en/no-such-page"]) {
    const headers = (await request.get(path)).headers();
    const policy = headers["content-security-policy"] ?? "";
    for (const part of ["default-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'"]) {
      expect(policy, `${path}: ${part}`).toContain(part);
    }
    expect(policy, `${path} allows eval`).not.toContain("unsafe-eval");
    expect(headers["x-content-type-options"], path).toBe("nosniff");
    expect(headers["x-frame-options"], path).toBe("DENY");
    expect(headers["strict-transport-security"], path).toContain("max-age=");
    expect(headers["referrer-policy"], path).toBe("strict-origin-when-cross-origin");
    expect(headers["x-powered-by"], path).toBeUndefined();
  }
});

test("the browser really refuses scripts and data from other sites", async ({ page }) => {
  await page.goto("/en/login");
  const blocked = await page.evaluate(async () => {
    const seen: string[] = [];
    document.addEventListener("securitypolicyviolation", (e) => seen.push(e.effectiveDirective));
    await fetch("https://example.com/").catch(() => {});
    const script = document.createElement("script");
    script.src = "https://example.com/x.js";
    await new Promise((done) => {
      script.onerror = done;
      document.head.append(script);
    });
    const image = new Image();
    await new Promise((done) => {
      image.onerror = done;
      image.src = "https://example.com/x.png";
    });
    return seen;
  });
  expect(blocked).toEqual(["connect-src", "script-src-elem", "img-src"]);
});

test("a form sent from another website is refused", async ({ request }) => {
  const send = (origin: string) =>
    request.post("/en/login", {
      headers: { origin, "next-action": "0".repeat(42), "content-type": "text/plain;charset=UTF-8" },
      data: "[]",
    });
  // An unknown action from our own page is only unknown; from elsewhere it is refused before that.
  const own = await send(new URL((await request.get("/en")).url()).origin);
  const foreign = await send("https://evil.example");
  expect(foreign.status()).toBe(500);
  expect(own.status(), "so it is the origin that was refused").toBeLessThan(500);
});

test("the session cookie cannot be read by scripts or sent from other sites", async ({ page }) => {
  await ownAddress(page);
  await signInOwner(page);
  const cookies = (await page.context().cookies()).filter((c) => c.name.includes("session"));
  expect(cookies.map((c) => [c.httpOnly, c.sameSite])).toEqual([[true, "Lax"]]);
});

test("the owner's door is not linked and not listed by search engines (ACC-05)", async ({ request }) => {
  expect(await (await request.get("/admin/sign-in")).text()).toMatch(/<meta name="robots" content="noindex/);
  for (const path of ["/en", "/en/login", "/en/vendor-login", "/bn/register", "/en/privacy"]) {
    expect(await (await request.get(path)).text(), path).not.toContain("/admin");
  }
});

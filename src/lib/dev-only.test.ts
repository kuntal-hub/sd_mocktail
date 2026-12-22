import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isDevOnlyPath } from "./dev-only";

describe("development-only pages", () => {
  it("covers the gallery and the brand preview, nothing else", () => {
    expect(isDevOnlyPath("/admin/brand-preview")).toBe(true);
    expect(isDevOnlyPath("/en/dev/components")).toBe(true);
    expect(isDevOnlyPath("/bn/dev")).toBe(true);
    expect(isDevOnlyPath("/en/developer")).toBe(false);
    expect(isDevOnlyPath("/admin")).toBe(false);
    expect(isDevOnlyPath("/en")).toBe(false);
  });
});

describe("proxy", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  async function run(path: string) {
    const { default: proxy } = await import("@/proxy");
    return proxy(new NextRequest(`http://localhost${path}`));
  }

  it("hides development pages when APP_ENV=production", async () => {
    vi.stubEnv("APP_ENV", "production");
    const res = await run("/admin/brand-preview");
    expect(res.headers.get("x-middleware-rewrite")).toContain("/en/__not-available");
    const gallery = await run("/bn/dev/components");
    expect(gallery.headers.get("x-middleware-rewrite")).toContain("/en/__not-available");
  });

  it("shows them in development and test", async () => {
    vi.stubEnv("APP_ENV", "test");
    const res = await run("/admin/brand-preview");
    expect(res.headers.get("x-middleware-rewrite")).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("sends a bare address to a language", async () => {
    vi.stubEnv("APP_ENV", "test");
    const res = await run("/");
    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);
    expect(res.headers.get("location")).toMatch(/\/(en|bn)$/);
  });
});

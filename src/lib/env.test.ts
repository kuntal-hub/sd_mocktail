import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ENV_KEYS, EnvError, parseEnv } from "./env";

const base = {
  MONGODB_URI: "mongodb://localhost:27017",
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000",
};

function problems(source: Record<string, string | undefined>): string[] {
  try {
    parseEnv(source);
    return [];
  } catch (e) {
    if (e instanceof EnvError) return e.problems;
    throw e;
  }
}

describe("environment validation (ENV-01..03, D-008)", () => {
  it("runs in development with only the database URI and the two auth values", () => {
    const env = parseEnv({ ...base, NODE_ENV: "development" });
    expect(env.appEnv).toBe("development");
    expect(env.email.provider).toBe("console");
    expect(env.storage.provider).toBe("local");
    expect(env.ai.provider).toBe("none");
    expect(env.mongodbDb).toBe("sd_mocktail");
    expect(env.appUrl).toBe("http://localhost:3000");
    expect(env.defaultLocale).toBe("en");
  });

  it("lists every missing value in one readable message", () => {
    const list = problems({});
    expect(list.some((p) => p.startsWith("MONGODB_URI"))).toBe(true);
    expect(list.some((p) => p.startsWith("BETTER_AUTH_SECRET"))).toBe(true);
    expect(list.some((p) => p.startsWith("BETTER_AUTH_URL"))).toBe(true);
    expect(() => parseEnv({})).toThrow(/\.env\.example/);
  });

  it("treats empty values in .env files as unset", () => {
    const env = parseEnv({ ...base, SMTP_HOST: "", EMAIL_PROVIDER: "" });
    expect(env.email.provider).toBe("console");
  });

  it("refuses console email and local storage in production", () => {
    const list = problems({
      ...base,
      NODE_ENV: "production",
      EMAIL_PROVIDER: "console",
      STORAGE_PROVIDER: "local",
      APP_URL: "https://example.com",
      CRON_SECRET: "c".repeat(32),
    });
    expect(list).toContain("EMAIL_PROVIDER: console is not allowed in production; use smtp or resend");
    expect(list).toContain("STORAGE_PROVIDER: local is not allowed in production; use cloudinary");
  });

  it("requires provider settings, APP_URL and CRON_SECRET in production", () => {
    const list = problems({ ...base, NODE_ENV: "production", EMAIL_PROVIDER: "smtp" });
    expect(list).toEqual(
      expect.arrayContaining([
        "SMTP_HOST: is required when EMAIL_PROVIDER=smtp",
        "EMAIL_FROM: is required when EMAIL_PROVIDER=smtp",
        "STORAGE_PROVIDER: is required in production (cloudinary)",
        "APP_URL: is required in production",
        "CRON_SECRET: is required in production",
      ]),
    );
  });

  it("lets a production build run with console email when APP_ENV=test (Playwright)", () => {
    const env = parseEnv({ ...base, NODE_ENV: "production", APP_ENV: "test" });
    expect(env.appEnv).toBe("test");
    expect(env.isProduction).toBe(false);
    expect(env.email.provider).toBe("console");
  });

  it("accepts a complete production configuration", () => {
    const env = parseEnv({
      ...base,
      NODE_ENV: "production",
      APP_URL: "https://sdmocktail.example/",
      CRON_SECRET: "c".repeat(32),
      EMAIL_PROVIDER: "resend",
      RESEND_API_KEY: "re_123",
      EMAIL_FROM: "SD Mocktail <hello@sdmocktail.example>",
      STORAGE_PROVIDER: "cloudinary",
      CLOUDINARY_CLOUD_NAME: "demo",
      CLOUDINARY_API_KEY: "1",
      CLOUDINARY_API_SECRET: "2",
      AI_PROVIDER: "gemini",
      GEMINI_API_KEY: "g",
      GEMINI_MODEL: "gemini-model-name",
    });
    expect(env.isProduction).toBe(true);
    expect(env.appUrl).toBe("https://sdmocktail.example");
    expect(env.email).toMatchObject({ provider: "resend", apiKey: "re_123" });
    expect(env.storage.provider).toBe("cloudinary");
    expect(env.ai).toMatchObject({ provider: "gemini", model: "gemini-model-name" });
  });

  it("rejects a short auth secret and a non-MongoDB URI", () => {
    const list = problems({ ...base, BETTER_AUTH_SECRET: "short", MONGODB_URI: "postgres://x" });
    expect(list.some((p) => p.startsWith("BETTER_AUTH_SECRET: must be at least 32"))).toBe(true);
    expect(list.some((p) => p.startsWith("MONGODB_URI: must start with"))).toBe(true);
  });
});

describe(".env.example", () => {
  const text = readFileSync(new URL("../../.env.example", import.meta.url), "utf8");
  const lines = text.split(/\r?\n/);
  const keys = lines.map((l) => /^([A-Z0-9_]+)=/.exec(l)?.[1]).filter((k): k is string => Boolean(k));

  it("lists exactly the variables the app reads (ENV-01)", () => {
    expect([...keys].sort()).toEqual([...ENV_KEYS].sort());
  });

  it("explains every variable with a comment above it", () => {
    for (const key of keys) {
      const i = lines.findIndex((l) => l.startsWith(`${key}=`));
      // a variable may share the comment of the group it belongs to (e.g. SMTP_*), so look upwards
      const above = lines.slice(0, i).reverse();
      const firstNonVar = above.find((l) => !/^[A-Z0-9_]+=/.test(l));
      expect(firstNonVar?.startsWith("#"), `${key} has no comment`).toBe(true);
    }
  });

  it("contains no real secrets", () => {
    for (const line of lines) {
      const value = /^[A-Z0-9_]+=(.*)$/.exec(line)?.[1] ?? "";
      expect(["", "console", "local", "none", "en", "http://localhost:3000"]).toContain(value);
    }
  });
});

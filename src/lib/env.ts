import { z } from "zod";

/**
 * Environment settings, validated with Zod at startup (requirements §3.5, HOST-05, D-008).
 * Development needs only MONGODB_URI, BETTER_AUTH_SECRET and BETTER_AUTH_URL.
 * APP_ENV=production refuses console email, local storage and demo data.
 */

const optionalString = z.string().min(1).optional();

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_ENV: z.enum(["development", "test", "production"]).optional(),
  APP_URL: z.url("must be a full URL such as https://example.com").optional(),
  MONGODB_URI: z
    .string({ error: "is required" })
    .min(1, "is required")
    .refine(
      (v) => v.startsWith("mongodb://") || v.startsWith("mongodb+srv://"),
      "must start with mongodb:// or mongodb+srv://",
    ),
  MONGODB_DB: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,38}$/, "may use letters, digits, _ and - (at most 38)")
    .default("sd_mocktail"),
  BETTER_AUTH_SECRET: z
    .string({ error: "is required (generate one: openssl rand -base64 32)" })
    .min(32, "must be at least 32 characters (generate one: openssl rand -base64 32)"),
  BETTER_AUTH_URL: z.url({ error: "is required, e.g. http://localhost:3000" }),
  EMAIL_PROVIDER: z.enum(["console", "smtp", "resend"]).optional(),
  EMAIL_FROM: optionalString,
  SMTP_HOST: optionalString,
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).optional(),
  SMTP_USER: optionalString,
  SMTP_PASS: optionalString,
  RESEND_API_KEY: optionalString,
  STORAGE_PROVIDER: z.enum(["local", "cloudinary"]).optional(),
  CLOUDINARY_CLOUD_NAME: optionalString,
  CLOUDINARY_API_KEY: optionalString,
  CLOUDINARY_API_SECRET: optionalString,
  AI_PROVIDER: z.enum(["none", "gemini"]).default("none"),
  GEMINI_API_KEY: optionalString,
  GEMINI_MODEL: optionalString,
  CRON_SECRET: z.string().min(32, "must be at least 32 characters").optional(),
  DEFAULT_LOCALE: z.enum(["en", "bn"]).default("en"),
});

type Raw = z.infer<typeof schema>;
/** Every variable the app reads, except NODE_ENV (set by Node and Next.js). .env.example lists exactly these. */
export const ENV_KEYS = Object.keys(schema.shape).filter((k) => k !== "NODE_ENV");

export type AppEnvName = "development" | "test" | "production";

export interface Env {
  appEnv: AppEnvName;
  isProduction: boolean;
  nodeEnv: Raw["NODE_ENV"];
  appUrl: string;
  mongodbUri: string;
  mongodbDb: string;
  authSecret: string;
  authUrl: string;
  email:
    | { provider: "console"; from: string }
    | { provider: "smtp"; from: string; host: string; port: number; user: string; pass: string }
    | { provider: "resend"; from: string; apiKey: string };
  storage:
    | { provider: "local" }
    | { provider: "cloudinary"; cloudName: string; apiKey: string; apiSecret: string };
  ai: { provider: "none" } | { provider: "gemini"; apiKey: string; model: string };
  cronSecret: string | null;
  defaultLocale: "en" | "bn";
}

export class EnvError extends Error {
  constructor(readonly problems: string[]) {
    super(
      [
        "Environment settings are not valid:",
        ...problems.map((p) => `  - ${p}`),
        "Copy .env.example to .env.local and fill in the values. docs/SETUP.md explains each one.",
      ].join("\n"),
    );
    this.name = "EnvError";
  }
}

/** Treats `NAME=` (empty) in .env files as unset. */
function withoutEmpty(source: Record<string, string | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(source)) {
    if (typeof v === "string" && v.trim() !== "") out[k] = v.trim();
  }
  return out;
}

export function resolveAppEnv(raw: { APP_ENV?: AppEnvName; NODE_ENV?: AppEnvName }): AppEnvName {
  if (raw.APP_ENV) return raw.APP_ENV;
  if (raw.NODE_ENV === "production") return "production";
  if (raw.NODE_ENV === "test") return "test";
  return "development";
}

/** Pure parser, used by getEnv() and the tests. Throws EnvError listing every problem at once. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const parsed = schema.safeParse(withoutEmpty(source));
  if (!parsed.success) {
    throw new EnvError(
      parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`),
    );
  }
  const r = parsed.data;
  const appEnv = resolveAppEnv(r);
  const isProduction = appEnv === "production";
  const problems: string[] = [];
  const need = (name: keyof Raw, why: string) => {
    if (r[name] === undefined) problems.push(`${name}: is required ${why}`);
  };

  const emailProvider = r.EMAIL_PROVIDER ?? (isProduction ? undefined : "console");
  if (!emailProvider) problems.push("EMAIL_PROVIDER: is required in production (smtp or resend)");
  if (isProduction && emailProvider === "console") {
    problems.push("EMAIL_PROVIDER: console is not allowed in production; use smtp or resend");
  }
  if (emailProvider === "smtp") {
    for (const n of ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "EMAIL_FROM"] as const) {
      need(n, "when EMAIL_PROVIDER=smtp");
    }
  }
  if (emailProvider === "resend") {
    need("RESEND_API_KEY", "when EMAIL_PROVIDER=resend");
    need("EMAIL_FROM", "when EMAIL_PROVIDER=resend");
  }

  const storageProvider = r.STORAGE_PROVIDER ?? (isProduction ? undefined : "local");
  if (!storageProvider) problems.push("STORAGE_PROVIDER: is required in production (cloudinary)");
  if (isProduction && storageProvider === "local") {
    problems.push("STORAGE_PROVIDER: local is not allowed in production; use cloudinary");
  }
  if (storageProvider === "cloudinary") {
    for (const n of ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"] as const) {
      need(n, "when STORAGE_PROVIDER=cloudinary");
    }
  }

  if (r.AI_PROVIDER === "gemini") {
    need("GEMINI_API_KEY", "when AI_PROVIDER=gemini");
    need("GEMINI_MODEL", "when AI_PROVIDER=gemini");
  }

  if (isProduction) {
    need("APP_URL", "in production");
    need("CRON_SECRET", "in production");
  }

  if (problems.length > 0) throw new EnvError(problems);

  const from = r.EMAIL_FROM ?? "SD Mocktail <no-reply@localhost>";
  const email: Env["email"] =
    emailProvider === "smtp"
      ? {
          provider: "smtp",
          from,
          host: r.SMTP_HOST!,
          port: r.SMTP_PORT!,
          user: r.SMTP_USER!,
          pass: r.SMTP_PASS!,
        }
      : emailProvider === "resend"
        ? { provider: "resend", from, apiKey: r.RESEND_API_KEY! }
        : { provider: "console", from };

  const storage: Env["storage"] =
    storageProvider === "cloudinary"
      ? {
          provider: "cloudinary",
          cloudName: r.CLOUDINARY_CLOUD_NAME!,
          apiKey: r.CLOUDINARY_API_KEY!,
          apiSecret: r.CLOUDINARY_API_SECRET!,
        }
      : { provider: "local" };

  const ai: Env["ai"] =
    r.AI_PROVIDER === "gemini"
      ? { provider: "gemini", apiKey: r.GEMINI_API_KEY!, model: r.GEMINI_MODEL! }
      : { provider: "none" };

  return {
    appEnv,
    isProduction,
    nodeEnv: r.NODE_ENV,
    appUrl: (r.APP_URL ?? r.BETTER_AUTH_URL).replace(/\/$/, ""),
    mongodbUri: r.MONGODB_URI,
    mongodbDb: r.MONGODB_DB,
    authSecret: r.BETTER_AUTH_SECRET,
    authUrl: r.BETTER_AUTH_URL.replace(/\/$/, ""),
    email,
    storage,
    ai,
    cronSecret: r.CRON_SECRET ?? null,
    defaultLocale: r.DEFAULT_LOCALE,
  };
}

let cached: Env | null = null;

/** Validated settings for this process. The first call validates; later calls reuse the result. */
export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}

/** Tests only: forget the cached settings after changing process.env. */
export function resetEnvCache(): void {
  cached = null;
}

/**
 * The APP_ENV decision without requiring the rest of the settings. Used by code that must refuse
 * development features in production (dev pages, demo data) even before the database is configured.
 */
export function currentAppEnv(): AppEnvName {
  const v = process.env.APP_ENV;
  const appEnv = v === "development" || v === "test" || v === "production" ? v : undefined;
  const n = process.env.NODE_ENV;
  const nodeEnv = n === "development" || n === "test" || n === "production" ? n : undefined;
  return resolveAppEnv({ APP_ENV: appEnv, NODE_ENV: nodeEnv });
}

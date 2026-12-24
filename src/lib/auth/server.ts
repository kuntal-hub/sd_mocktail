import "server-only";
import { APIError } from "better-auth/api";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { nextCookies } from "better-auth/next-js";
import { emailOTP, twoFactor } from "better-auth/plugins";
import { limits } from "@/config/limits";
import { ROLES } from "@/core/permissions";
import { connectDb } from "@/lib/db/mongoose";
import { type Env, getEnv } from "@/lib/env";
import { getBusinessContext } from "@/modules/business/queries";
import { sendAccountEmail } from "@/modules/notifications/service";
import { findAuthUserByEmail } from "@/modules/users/queries";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/modules/users/schema";

/**
 * Better Auth on the same MongoDB client as Mongoose (ARCHITECTURE §5).
 *
 * It has no public HTTP endpoints (D-092): every sign-in step is one of our server actions, which
 * call `auth.api` after our own rate limits, role checks and wording. Next.js checks the origin of
 * server actions, so there is no second CSRF surface to look after.
 *
 * No cookie cache (D-067): each check reads the session from the database, so blocking works at once.
 */
export const BLOCKED_CODE = "ACCOUNT_BLOCKED";
const SESSION_DAYS = 30;

type MongoClientLike = Parameters<typeof mongodbAdapter>[1] extends infer C | undefined
  ? C extends { client?: infer M }
    ? NonNullable<M>
    : never
  : never;

function build(env: Env, client: MongoClientLike) {
  return betterAuth({
    appName: "SD Mocktail & Event Management",
    baseURL: env.authUrl,
    secret: env.authSecret,
    trustedOrigins: [...new Set([env.authUrl, env.appUrl])],
    telemetry: { enabled: false },
    database: mongodbAdapter(client.db(env.mongodbDb), { client, usePlural: true }),
    user: {
      additionalFields: {
        role: { type: [...ROLES], required: true, input: false },
        locale: { type: ["en", "bn"], required: false, input: false },
        blockedAt: { type: "date", required: false, input: false },
      },
    },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true, // people are created by modules/users/service.ts after proving their email
      requireEmailVerification: true,
      minPasswordLength: PASSWORD_MIN,
      maxPasswordLength: PASSWORD_MAX,
      revokeSessionsOnPasswordReset: true,
    },
    session: {
      expiresIn: SESSION_DAYS * 24 * 60 * 60,
      // Server components cannot renew cookies, so a session simply lasts its fixed time.
      disableSessionRefresh: true,
      cookieCache: { enabled: false },
    },
    rateLimit: { enabled: false }, // lib/rate-limit.ts, called by our actions (D-066)
    advanced: {
      cookiePrefix: "sd",
      useSecureCookies: env.authUrl.startsWith("https://"),
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session, ctx) => {
            const user = await ctx?.context.internalAdapter.findUserById(session.userId);
            const blockedAt = (user as { blockedAt?: Date | null } | null | undefined)?.blockedAt;
            if (blockedAt) throw new APIError("FORBIDDEN", { code: BLOCKED_CODE, message: "blocked" });
          },
        },
      },
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: limits.otp.expiresInSeconds,
        allowedAttempts: limits.otp.maxAttempts,
        storeOTP: "hashed",
        disableSignUp: true,
        sendVerificationOTP: async ({ email, otp, type }) => {
          if (type !== "sign-in" && type !== "forget-password") return;
          const ctx = await getBusinessContext();
          const user = await findAuthUserByEmail(ctx, email);
          if (!user) return;
          await sendAccountEmail(ctx, {
            type: type === "sign-in" ? "signInCode" : "resetCode",
            to: user.email,
            locale: user.locale,
            name: user.name,
            code: otp,
          });
        },
      }),
      twoFactor({ issuer: "SD Mocktail" }),
      nextCookies(), // must stay last: it writes the cookies set by auth.api calls in server actions
    ],
  });
}

export type Auth = ReturnType<typeof build>;

let cached: { key: string; auth: Auth } | null = null;

export async function getAuth(): Promise<Auth> {
  const env = getEnv();
  const m = await connectDb();
  const key = `${env.mongodbUri}#${env.mongodbDb}`;
  if (cached?.key !== key) cached = { key, auth: build(env, m.connection.getClient()) };
  return cached.auth;
}

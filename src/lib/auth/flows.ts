import "server-only";
import { isAPIError } from "better-auth/api";
import { hashPassword } from "better-auth/crypto";
import { AppError } from "@/core/errors";
import type { Role } from "@/core/permissions";
import { enforceRateLimit, type RateLimitName, resetRateLimit } from "@/lib/rate-limit";
import type { BusinessContext } from "@/lib/db/scoped";
import { sendAccountEmail } from "@/modules/notifications/service";
import { type AuditEntry, recordAudit } from "@/modules/system/service";
import { type AuthUser, findAuthUserByEmail } from "@/modules/users/queries";
import { getEnv } from "@/lib/env";
import { requestInfo } from "./request";
import { BLOCKED_CODE, getAuth } from "./server";

/**
 * Sign-in steps (CUS-02, SEC-04, SEC-05). Customers and vendors share one door; the owner has a
 * separate one, and neither door says that an account belongs to the other.
 */
export type Door = "public" | "admin";

const doorFits = (door: Door, role: Role) => (role === "owner") === (door === "admin");

const wrongDetails = () =>
  new AppError("VALIDATION", { messageKey: "auth.errors.invalidCredentials" });

/** Better Auth's error codes in our words. Anything unexpected is re-thrown and logged. */
function translateError(error: unknown): never {
  if (!isAPIError(error)) throw error;
  const code = (error.body as { code?: string } | undefined)?.code;
  switch (code) {
    case "INVALID_EMAIL_OR_PASSWORD":
    case "EMAIL_NOT_VERIFIED":
      throw wrongDetails();
    case BLOCKED_CODE:
      throw new AppError("FORBIDDEN", { messageKey: "auth.errors.blocked" });
    case "INVALID_OTP":
    case "USER_NOT_FOUND":
    case "INVALID_CODE":
    case "INVALID_BACKUP_CODE":
    // Used-up and expired codes only exist for real accounts, so they must not look different (SEC-05).
    case "OTP_EXPIRED":
    case "TOO_MANY_ATTEMPTS":
      throw new AppError("VALIDATION", {
        messageKey: "auth.errors.codeInvalid",
        fieldErrors: { code: "auth.errors.codeInvalid" },
      });
    case "TOTP_NOT_ENABLED":
    case "TOTP_ALREADY_ENABLED":
    case "TWO_FACTOR_NOT_ENABLED":
      throw new AppError("CONFLICT"); // switched on or off in another tab meanwhile
    case "INVALID_PASSWORD":
      throw new AppError("VALIDATION", {
        fieldErrors: { currentPassword: "auth.errors.currentPasswordWrong" },
      });
    default:
      throw error;
  }
}

async function limitBoth(
  headers: Headers,
  email: string,
  perEmail: RateLimitName,
  perIp: RateLimitName,
): Promise<void> {
  const { ip } = requestInfo(headers);
  if (ip) await enforceRateLimit(perIp, "ip", ip);
  await enforceRateLimit(perEmail, "email", email);
}

async function audit(
  ctx: BusinessContext,
  headers: Headers,
  action: string,
  user: Pick<AuthUser, "id" | "role">,
): Promise<void> {
  const entry: AuditEntry = {
    actorUserId: user.id,
    actorRole: user.role,
    category: "auth",
    action,
    entity: "user",
    entityId: user.id.toHexString(),
    ...requestInfo(headers),
  };
  await recordAudit(ctx, entry, { ipSalt: getEnv().authSecret });
}

export interface SignedIn {
  role: Role;
  locale: "en" | "bn";
  /** The owner switched on two-step sign-in and still has to enter a code. */
  twoFactor: boolean;
}

export async function signInWithPassword(
  ctx: BusinessContext,
  headers: Headers,
  door: Door,
  input: { email: string; password: string },
): Promise<SignedIn> {
  await limitBoth(headers, input.email, "signIn", "signInIp");
  const user = await findAuthUserByEmail(ctx, input.email);
  if (!user || !doorFits(door, user.role)) {
    await hashPassword(input.password); // take as long as a real check would
    throw wrongDetails();
  }
  const auth = await getAuth();
  let twoFactor = false;
  try {
    const result = await auth.api.signInEmail({ body: input, headers });
    twoFactor = "twoFactorRedirect" in result && result.twoFactorRedirect === true;
  } catch (error) {
    await audit(ctx, headers, "sign_in.failed", user);
    translateError(error);
  }
  await resetRateLimit("signIn", "email", input.email);
  await audit(ctx, headers, twoFactor ? "sign_in.second_step" : "sign_in", user);
  return { role: user.role, locale: user.locale, twoFactor };
}

/** Second step for the owner: a code from the authenticator app, or a recovery code. */
export async function finishTwoFactor(
  ctx: BusinessContext,
  headers: Headers,
  input: { code: string; recovery: boolean },
): Promise<void> {
  const { ip } = requestInfo(headers);
  if (ip) await enforceRateLimit("otpVerify", "ip", ip);
  const auth = await getAuth();
  let email: string | undefined;
  try {
    const result = input.recovery
      ? await auth.api.verifyBackupCode({ body: { code: input.code }, headers })
      : await auth.api.verifyTOTP({ body: { code: input.code }, headers });
    email = result.user?.email;
  } catch (error) {
    const code = isAPIError(error) ? (error.body as { code?: string } | undefined)?.code : undefined;
    if (code === "INVALID_TWO_FACTOR_COOKIE") {
      throw new AppError("UNAUTHENTICATED", { messageKey: "auth.errors.signInAgain" });
    }
    if (code?.includes("LOCKED") || code?.includes("TOO_MANY")) throw new AppError("RATE_LIMITED");
    translateError(error);
  }
  const user = email ? await findAuthUserByEmail(ctx, email) : null;
  if (user) await audit(ctx, headers, input.recovery ? "sign_in.recovery_code" : "sign_in", user);
}

/** Always succeeds from the caller's point of view (SEC-05). */
export async function sendSignInCode(ctx: BusinessContext, headers: Headers, email: string): Promise<void> {
  await limitBoth(headers, email, "otpSend", "otpSendIp");
  const user = await findAuthUserByEmail(ctx, email);
  if (!user || !doorFits("public", user.role)) return;
  const auth = await getAuth();
  await auth.api.sendVerificationOTP({ body: { email, type: "sign-in" } });
}

export async function signInWithCode(
  ctx: BusinessContext,
  headers: Headers,
  input: { email: string; code: string },
): Promise<SignedIn> {
  await limitBoth(headers, input.email, "otpVerify", "signInIp");
  const user = await findAuthUserByEmail(ctx, input.email);
  if (!user || !doorFits("public", user.role)) {
    throw new AppError("VALIDATION", {
      messageKey: "auth.errors.codeInvalid",
      fieldErrors: { code: "auth.errors.codeInvalid" },
    });
  }
  const auth = await getAuth();
  try {
    await auth.api.signInEmailOTP({ body: { email: input.email, otp: input.code }, headers });
  } catch (error) {
    translateError(error);
  }
  await audit(ctx, headers, "sign_in.code", user);
  return { role: user.role, locale: user.locale, twoFactor: false };
}

/** Signs in someone who has just proven their email by finishing registration. */
export async function signInAfterRegistration(
  ctx: BusinessContext,
  headers: Headers,
  email: string,
): Promise<void> {
  const auth = await getAuth();
  const otp = await auth.api.createVerificationOTP({ body: { email, type: "sign-in" } });
  try {
    await auth.api.signInEmailOTP({ body: { email, otp }, headers });
  } catch (error) {
    translateError(error);
  }
  const user = await findAuthUserByEmail(ctx, email);
  if (user) await audit(ctx, headers, "sign_in", user);
}

/** Always succeeds from the caller's point of view (SEC-05). The owner uses `pnpm owner:reset`. */
export async function sendResetCode(ctx: BusinessContext, headers: Headers, email: string): Promise<void> {
  await limitBoth(headers, email, "otpSend", "otpSendIp");
  const user = await findAuthUserByEmail(ctx, email);
  if (!user || !doorFits("public", user.role)) return;
  const auth = await getAuth();
  await auth.api.requestPasswordResetEmailOTP({ body: { email } });
}

/** Sets the new password and signs the account out everywhere. */
export async function resetPassword(
  ctx: BusinessContext,
  headers: Headers,
  input: { email: string; code: string; password: string },
): Promise<void> {
  await limitBoth(headers, input.email, "otpVerify", "signInIp");
  const user = await findAuthUserByEmail(ctx, input.email);
  if (!user || !doorFits("public", user.role)) {
    throw new AppError("VALIDATION", {
      messageKey: "auth.errors.codeInvalid",
      fieldErrors: { code: "auth.errors.codeInvalid" },
    });
  }
  const auth = await getAuth();
  try {
    await auth.api.resetPasswordEmailOTP({
      body: { email: input.email, otp: input.code, password: input.password },
    });
  } catch (error) {
    translateError(error);
  }
  await resetRateLimit("signIn", "email", input.email);
  await audit(ctx, headers, "password.reset", user);
  await sendAccountEmail(ctx, {
    type: "passwordChanged",
    to: user.email,
    locale: user.locale,
    name: user.name,
  });
}

/** Changes the password of the signed-in person and signs out their other devices. */
export async function changePassword(
  ctx: BusinessContext,
  headers: Headers,
  email: string,
  input: { currentPassword: string; newPassword: string },
): Promise<void> {
  await enforceRateLimit("signIn", "email", email);
  const auth = await getAuth();
  try {
    await auth.api.changePassword({ body: { ...input, revokeOtherSessions: true }, headers });
  } catch (error) {
    translateError(error);
  }
  await resetRateLimit("signIn", "email", email);
  const user = await findAuthUserByEmail(ctx, email);
  if (!user) return;
  await audit(ctx, headers, "password.changed", user);
  await sendAccountEmail(ctx, {
    type: "passwordChanged",
    to: user.email,
    locale: user.locale,
    name: user.name,
  });
}

export async function signOut(headers: Headers): Promise<void> {
  const auth = await getAuth();
  await auth.api.signOut({ headers });
}

// ---------------------------------------------------------------------------------------------
// Two-step sign-in, set up by the owner (IMP-13)
// ---------------------------------------------------------------------------------------------

type SignedInPerson = BusinessContext & Pick<AuthUser, "id" | "role" | "email">;

/** Every change asks for the password again, with the same limit as signing in. */
async function withPassword<T>(email: string, run: () => Promise<T>): Promise<T> {
  await enforceRateLimit("signIn", "email", email);
  const result = await run().catch(translateError);
  await resetRateLimit("signIn", "email", email);
  return result;
}

/** Prepares the secret for the app. Nothing changes until a code from the app is entered. */
export async function startTwoFactor(person: SignedInPerson, headers: Headers, password: string): Promise<string> {
  const auth = await getAuth();
  const result = await withPassword(person.email, () =>
    auth.api.enableTwoFactor({ body: { password, method: "totp" }, headers }),
  );
  if (!("totpURI" in result) || !result.totpURI) throw new Error("no authenticator address was returned");
  return result.totpURI;
}

/** Switches it on and returns the recovery codes, which are shown this once. */
export async function confirmTwoFactor(person: SignedInPerson, headers: Headers, code: string): Promise<string[]> {
  await enforceRateLimit("otpVerify", "email", person.email);
  const auth = await getAuth();
  await auth.api.verifyTOTP({ body: { code }, headers }).catch(translateError);
  await audit(person, headers, "two_factor.on", person);
  return (await auth.api.viewBackupCodes({ body: { userId: person.id.toHexString() } })).backupCodes;
}

export async function newRecoveryCodes(person: SignedInPerson, headers: Headers, password: string): Promise<string[]> {
  const auth = await getAuth();
  const { backupCodes } = await withPassword(person.email, () =>
    auth.api.generateBackupCodes({ body: { password }, headers }),
  );
  await audit(person, headers, "two_factor.new_codes", person);
  return backupCodes;
}

export async function stopTwoFactor(person: SignedInPerson, headers: Headers, password: string): Promise<void> {
  const auth = await getAuth();
  await withPassword(person.email, () => auth.api.disableTwoFactor({ body: { password }, headers }));
  await audit(person, headers, "two_factor.off", person);
}

export async function countRecoveryCodes(userId: AuthUser["id"]): Promise<number> {
  const auth = await getAuth();
  return (await auth.api.viewBackupCodes({ body: { userId: userId.toHexString() } })).backupCodes.length;
}
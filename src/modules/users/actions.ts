"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppError } from "@/core/errors";
import { type Result, toResult } from "@/core/result";
import {
  changePassword,
  finishTwoFactor,
  resetPassword,
  sendResetCode,
  sendSignInCode,
  signInAfterRegistration,
  signInWithCode,
  signInWithPassword,
  signOut,
} from "@/lib/auth/flows";
import { requireUser } from "@/lib/auth/guards";
import { landingPath } from "@/lib/auth/paths";
import { requestInfo } from "@/lib/auth/request";
import { getEnv } from "@/lib/env";
import { isLocale, type Locale } from "@/lib/i18n/routing";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getBusinessContext } from "@/modules/business/queries";
import { REGISTRATION_COOKIE } from "./constants";
import { findPendingRegistration } from "./queries";
import {
  codeForm,
  codeSignIn,
  customerRegistration,
  emailForm,
  passwordChange,
  passwordReset,
  passwordSignIn,
  twoFactorForm,
  vendorRegistration,
} from "./schema";
import {
  completeRegistration,
  deleteOtherSessions,
  resendRegistrationCode,
  startRegistration,
} from "./service";

/**
 * Account actions for people who are not signed in yet. Each one: rate limit → Zod → service.
 * Inputs are `unknown` on purpose: anything can be posted to a server action.
 */
const localeOf = (value: unknown): Locale => (isLocale(value) ? value : getEnv().defaultLocale);

async function limitRegistration(email: string): Promise<void> {
  const { ip } = requestInfo(await headers());
  if (ip) await enforceRateLimit("register", "ip", ip);
  await enforceRateLimit("register", "email", email);
}

async function rememberRegistration(token: string): Promise<void> {
  (await cookies()).set(REGISTRATION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: getEnv().authUrl.startsWith("https://"),
    path: "/",
    maxAge: 60 * 60,
  });
}

async function registrationToken(): Promise<string> {
  const token = (await cookies()).get(REGISTRATION_COOKIE)?.value;
  if (!token) throw new AppError("NOT_FOUND", { messageKey: "auth.errors.registrationExpired" });
  return token;
}

export async function registerCustomerAction(input: unknown, locale: unknown): Promise<Result<null>> {
  const lang = localeOf(locale);
  const result = await toResult(async () => {
    const data = customerRegistration.parse(input);
    await limitRegistration(data.email);
    const { token } = await startRegistration(await getBusinessContext(), { role: "customer", data }, lang);
    await rememberRegistration(token);
    return null;
  });
  if (result.ok) redirect(`/${lang}/verify-email`);
  return result;
}

export async function registerVendorAction(input: unknown, locale: unknown): Promise<Result<null>> {
  const lang = localeOf(locale);
  const result = await toResult(async () => {
    const data = vendorRegistration.parse(input);
    await limitRegistration(data.email);
    const { token } = await startRegistration(await getBusinessContext(), { role: "vendor", data }, lang);
    await rememberRegistration(token);
    return null;
  });
  if (result.ok) redirect(`/${lang}/verify-email`);
  return result;
}

export async function verifyRegistrationAction(input: unknown, locale: unknown): Promise<Result<string>> {
  const lang = localeOf(locale);
  const result = await toResult(async () => {
    const { code } = codeForm.parse(input);
    const requestHeaders = await headers();
    const { ip } = requestInfo(requestHeaders);
    if (ip) await enforceRateLimit("otpVerifyIp", "ip", ip);
    const ctx = await getBusinessContext();
    const account = await completeRegistration(ctx, await registrationToken(), code);
    (await cookies()).delete(REGISTRATION_COOKIE);
    await signInAfterRegistration(ctx, requestHeaders, account.email);
    return landingPath(account.role, lang);
  });
  if (result.ok) redirect(result.data);
  return result;
}

export async function resendRegistrationCodeAction(): Promise<Result<null>> {
  return toResult(async () => {
    const token = await registrationToken();
    const pending = await findPendingRegistration(token);
    if (!pending) throw new AppError("NOT_FOUND", { messageKey: "auth.errors.registrationExpired" });
    await enforceRateLimit("otpSend", "email", pending.email);
    await resendRegistrationCode(await getBusinessContext(), token);
    return null;
  });
}

export async function signInAction(input: unknown, next: unknown): Promise<Result<string>> {
  const result = await toResult(async () => {
    const data = passwordSignIn.parse(input);
    const who = await signInWithPassword(await getBusinessContext(), await headers(), "public", data);
    return landingPath(who.role, who.locale, next);
  });
  if (result.ok) redirect(result.data);
  return result;
}

export async function sendSignInCodeAction(input: unknown): Promise<Result<null>> {
  return toResult(async () => {
    const { email } = emailForm.parse(input);
    await sendSignInCode(await getBusinessContext(), await headers(), email);
    return null;
  });
}

export async function signInWithCodeAction(input: unknown, next: unknown): Promise<Result<string>> {
  const result = await toResult(async () => {
    const data = codeSignIn.parse(input);
    const who = await signInWithCode(await getBusinessContext(), await headers(), data);
    return landingPath(who.role, who.locale, next);
  });
  if (result.ok) redirect(result.data);
  return result;
}

export async function sendResetCodeAction(input: unknown): Promise<Result<null>> {
  return toResult(async () => {
    const { email } = emailForm.parse(input);
    await sendResetCode(await getBusinessContext(), await headers(), email);
    return null;
  });
}

export async function resetPasswordAction(input: unknown, locale: unknown): Promise<Result<null>> {
  const lang = localeOf(locale);
  const result = await toResult(async () => {
    const data = passwordReset.parse(input);
    await resetPassword(await getBusinessContext(), await headers(), data);
    return null;
  });
  if (result.ok) redirect(`/${lang}/login?changed=1`);
  return result;
}

/**
 * Signs out and says where to go. The button then loads that page in full, because Next.js keeps the
 * last few pages hidden in the browser and a soft redirect would leave private screens there (D-094).
 */
export async function signOutAction(locale: unknown): Promise<string> {
  await signOut(await headers());
  return `/${localeOf(locale)}/login`;
}

// ---------------------------------------------------------------------------------------------
// Signed in: the same for customers, vendors and the owner
// ---------------------------------------------------------------------------------------------

export async function changePasswordAction(input: unknown): Promise<Result<null>> {
  return toResult(async () => {
    const actor = await requireUser();
    const data = passwordChange.parse(input);
    await changePassword(actor, await headers(), actor.email, data);
    return null;
  });
}

/** Returns how many other devices were signed out. */
export async function signOutOthersAction(): Promise<Result<number>> {
  return toResult(async () => {
    const actor = await requireUser();
    return deleteOtherSessions(actor.userId, actor.sessionId);
  });
}

// ---------------------------------------------------------------------------------------------
// The owner's door
// ---------------------------------------------------------------------------------------------

export async function ownerSignInAction(input: unknown, next: unknown): Promise<Result<string>> {
  const result = await toResult(async () => {
    const data = passwordSignIn.parse(input);
    const who = await signInWithPassword(await getBusinessContext(), await headers(), "admin", data);
    return who.twoFactor ? "/admin/two-factor" : landingPath("owner", "en", next);
  });
  if (result.ok) redirect(result.data);
  return result;
}

export async function ownerTwoFactorAction(input: unknown): Promise<Result<null>> {
  const result = await toResult(async () => {
    const data = twoFactorForm.parse(input);
    await finishTwoFactor(await getBusinessContext(), await headers(), data);
    return null;
  });
  if (result.ok) redirect("/admin");
  return result;
}

export async function ownerSignOutAction(): Promise<string> {
  await signOut(await headers());
  return "/admin/sign-in";
}

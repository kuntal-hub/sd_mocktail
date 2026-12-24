# Phase 2: Accounts, roles and shells

Status: see `docs/PROGRESS.md`.
Prerequisites: Phase 1 DONE.
Read (requirements.md): §1, §3.5, §4, §5.4–5.8, §6, §12 (CUS-01 to 03), §13 (VEN-01, 02), §15.1, §17.2, §19.2, §19.4.
Also read: `docs/ARCHITECTURE.md` §4.3–4.6, §5, §6.7–6.8, §8, §10; `docs/DATA-MODEL.md` §1, §2 (businesses, settings), §3 (customers, vendors), §10 (notifications, templates, emailLog), §11 (auditLogs, rateLimits, mediaAssets).
Decisions to apply: D-010, D-012, D-013, D-042, D-045, D-046, D-061, D-065…D-069.

## Goal
All three roles can register or be created, sign in and out, and reach their own shell. Every server entry point checks session, role and ownership.

## Tasks (outline; refine at the start of the session)

- [x] 2.1 Better Auth on the shared Mongo client, server only (D-092: no client, no `/api/auth` route): email+password, emailOTP (sign-in, verification, forget-password; 10 min, 5 attempts, hashed), twoFactor; `role`, `phone`, `locale`, `blockedAt`, consent fields; `usePlural`; no cookie cache; custom rate-limit storage. Files: `src/lib/auth/{server,flows,request}.ts`
- [x] 2.2 Guards and session helpers (`requireOwner`, `requireCustomer`, `requireVendor`, ownership helpers returning NOT_FOUND). Files: `src/lib/auth/guards.ts`, `tests/security/access.test.ts`
- [x] 2.3 Rate limiter on MongoDB (D-066). Files: `src/lib/rate-limit.ts`, `src/modules/system/{model,service}.ts`, `tests/integration/rate-limit.test.ts`
- [x] 2.4 Customer registration (name, email, phone +91 validation, password, consent linked to privacy policy) with non-enumerating action (D-068), email OTP verification, profile created in the same transaction (D-092), link owner-created profile by verified email (D-012). Files: `src/app/[locale]/(auth)/register/*`, `src/modules/customers/*`
- [x] 2.5 Sign-in by password or OTP; forgot password by OTP; locale applied from account. Browser tests: `e2e/flows/accounts.spec.ts`. Files: `src/app/[locale]/(auth)/{login,forgot-password,verify-email}/*`
- [x] 2.6 Vendor registration (business info, contact, services, areas, OTP, password) → `pending`; status screen for pending/rejected/suspended. Files: `src/app/[locale]/(auth)/vendor-register/*`, `src/app/[locale]/vendor/page.tsx`, `src/modules/vendors/*`
- [x] 2.7 Owner scripts: `pnpm owner:create` (terminal prompts, refuses second owner), `pnpm owner:reset`. Files: `scripts/owner-create.ts`, `scripts/owner-reset.ts`, `tests/security/sign-in.test.ts`
- [x] 2.8 Admin sign-in (unlinked, noindex) + optional TOTP two-step with recovery codes. Files: `src/app/admin/(auth)/{sign-in,two-factor}/*`
- [x] 2.9 Shells and navigation: `PanelShell` (customer, vendor) and `AdminShell` (8 groups, 30 items; only built items linked), bottom nav ≤5 + More sheet. Files: `src/components/panel/*`, `src/app/[locale]/account/layout.tsx`, `src/app/[locale]/vendor/layout.tsx`, `src/app/admin/layout.tsx`
- [x] 2.10 Customer profile: details, saved addresses, language, notification choices, change password, sign out other devices, request account deletion. Files: `src/app/[locale]/account/profile/*`
- [x] 2.11 Media module + signed uploads (type/size validated, direct to Cloudinary or local) + private files through `/api/files/[assetId]`. Includes the **Cloudinary storage provider** (`src/lib/storage/cloudinary.ts`: upload, public URL, expiring signed URL for `authenticated` files, delete; PDFs need "Allow delivery of PDF" in Cloudinary settings) deferred from Phase 1 (D-081). Files: `src/modules/media/*`, `src/lib/storage/cloudinary.ts`, `src/app/api/files/[assetId]/route.ts` (signing is a server action, D-096)
- [x] 2.12 Vendor profile and private documents. Files: `src/app/[locale]/vendor/{profile,documents}/*`
- [x] 2.13 Admin customers (add, edit, view, block → sessions revoked) and vendors (add, edit, approve, reject with reason, suspend). Files: `src/app/admin/(panel)/{customers,vendors}/*`, `tests/integration/people-admin.test.ts`, `e2e/flows/owner-people.spec.ts`
- [x] 2.14 Business Profile (name, contact, address, hours, social, UPI fields shown later, logo choice/replacement) and Settings base screen. Files: `src/app/admin/business-profile/*`, `src/app/admin/settings/*`
- [x] 2.15 Notifications base: `notify()`, in-app list with read/unread, bell with 30 s polling (`/api/poll/notifications`), email templates (bilingual, branded) via outbox (D-065), owner templates screen with on/off and wording; events: new customer, new vendor registration. Files: `src/modules/notifications/*`, `src/app/api/poll/notifications/route.ts`, `src/app/admin/notifications/*`, `src/app/[locale]/{account,vendor}/notifications/*`
- [x] 2.16 Security & Permissions: active sessions, two-step setup, sign-in history, audit log viewer, read-only role table from `core/permissions.ts`. Files: `src/app/admin/security/*`
- [x] 2.17 Security headers + one CSP for all pages (D-099, replaces D-061); no route changes data on the strength of a cookie. Files: `next.config.ts`, `tests/design/rules.test.ts`
- [x] 2.18 Setup guide shell (ADM-06): profile item live; others appear as their phases land. Files: `src/app/admin/setup/*`
- [x] 2.19 Admin dashboard shell (no invented figures: only counts that exist, e.g. customers, vendors to approve). Files: `src/app/admin/page.tsx`
- [x] 2.20 Forbidden-field test harness (SEC-03) used by every later phase. Files: `tests/security/forbidden-fields.test.ts`, `e2e/security/forbidden.spec.ts`
- [x] 2.21 `/admin/brand-preview` now requires the owner.

## Acceptance (§23)

- [x] All three roles can sign in and out. (`e2e/flows/accounts.spec.ts`: customer, vendor, owner)
- [x] Every cross-role and cross-owner access attempt is refused in tests. (`access.test.ts`, `uploads.test.ts`, `owner-security.test.ts`, `accounts.spec.ts`)
- [x] A pending vendor sees only the waiting screen. (`access.test.ts`, `accounts.spec.ts`)
- [x] Password reset works. (`sign-in.test.ts`, `accounts.spec.ts`)
- [x] No second owner can be created. (`sign-in.test.ts`: script, two at once, and the database itself)
- [x] Phase gate (§0.3) incl. en/bn screens at 360/768/1440. (PROGRESS.md, phase gate log)

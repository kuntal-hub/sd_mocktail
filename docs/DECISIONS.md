# Decisions

Numbered decisions, each with a one-line reason. Never renumber. If a decision changes, add a new one and mark the old one "Superseded by D-0xx".

- **Accepted**: in force.
- **Proposed**: in force as the default, but waits for the user's answer under "Open questions" at the end of this file.

Last reviewed: 2026-12-22 (Phase 1A).

---

## Process and tooling

| ID | Decision | Reason | Status |
|---|---|---|---|
| D-001 | requirements.md is the approved design. Skills that want to brainstorm or re-plan use it as the design and do not re-ask settled questions. | §0.1 says so. | Accepted |
| D-002 | Pin `typescript` to **6.0.3** exactly. | Latest is 7.1.2 (checked 2026-12-22); `eslint-config-next@16.5.3` declares peer `typescript >=4.8.4 <6.1.0`. | Accepted |
| D-003 | Pin `mongodb` to **7.9.1** exactly and force it with `pnpm.overrides`. Do **not** take 7.10.x. Verify with `pnpm why mongodb` (one version only). | `mongoose@9.13.6` depends on `mongodb ~7.9` (excludes 7.10); Better Auth's adapter accepts `^6 \|\| ^7`; `mongodb-memory-server-core@12.1.0` wants `^7.9.0`. 7.9.1 satisfies all three. Latest overall is 8.0.0 (forbidden). | Accepted |
| D-004 | Version baseline found on 2026-12-22, to pin in Phase 1B (re-check patch levels at install time): next 16.5.3, react/react-dom 19.3.1, eslint-config-next 16.5.3, mongoose 9.13.6, better-auth + @better-auth/mongo-adapter 1.7.31, next-intl 4.17.4, zod 4.6.7, tailwindcss 4.3.5, gsap 3.15.1, @gsap/react 2.1.2, lenis 1.3.32, three 0.188.0, @react-three/fiber 9.8.2, @react-three/drei 10.7.9, recharts 3.11.3, @google/genai 3.12.0, vitest 5.1.2, mongodb-memory-server 12.1.0, @playwright/test 1.66.1, @reduxjs/toolkit 2.16.0, react-hook-form 7.94.0, nodemailer 11.1.0, resend 6.50.1, cloudinary 2.12.0, sharp 0.35.6. | Recorded so later sessions do not guess. | Accepted |
| D-005 | Next.js 16 conventions: request interception lives in `src/proxy.ts` (not `middleware.ts`); `next lint` no longer exists, so `pnpm lint` runs the ESLint CLI with a flat config. Before using a framework API, check the installed version's own docs (`node_modules/next/dist/docs` if present). | These versions are newer than the model's training data. | Accepted |
| D-006 | Local machine: Windows 11, Node 24.11, pnpm 10.28.1, git 2.52. Git Bash failed to start in Phase 1A (fork error), so use PowerShell; write files with BOM-free UTF-8 (a BOM breaks shebang scripts). | Seen in Phase 1A. | Accepted |
| D-007 | Commit messages: `phase-N: <what changed>`. One commit per finished task. | §0.1 step 7. | Accepted |
| D-008 | Add `APP_ENV` (`development` \| `test` \| `production`) alongside the spec's variables. Refusals of console email, local storage and demo data key off `APP_ENV=production`, defaulting to `production` when `NODE_ENV=production` and `APP_ENV` is unset. | Playwright must run against a real `next build && next start` (NODE_ENV=production) using console email; without a separate flag that is impossible or would weaken the refusal. | Accepted |

## Data and identity

| ID | Decision | Reason | Status |
|---|---|---|---|
| D-010 | Collection names are explicit camelCase plurals (`bookings`, `quotationRevisions`, ...). Better Auth uses `usePlural: true` (`users`, `sessions`, `accounts`, `verifications`, `twoFactors`). | Predictable names for indexes, backups and scripts. | Accepted |
| D-011 | The **booking case** is the `bookings` collection and carries the status machine. The `enquiries` collection holds the immutable copy of what was submitted. Both are created in one transaction on submit. | Joins §15.2 ("one booking case holds the whole journey") with §19.1 (separate Enquiries and Bookings collections). | Accepted |
| D-012 | Customers created by the owner or by a guest quick quote/contact form get a `customers` profile with `userId: null`. When someone registers, the profile is linked only by **verified email**, never by the unverified phone. | Avoids duplicate customers without letting an unverified phone claim someone's history. | Accepted |
| D-013 | Better Auth creates the `users` row; the customer or vendor profile is created in Better Auth's `databaseHooks.user.create.after` and repaired lazily by `ensureProfile()` on first access. | Better Auth's writes cannot join our Mongoose transaction, so the profile step must be idempotent and self-healing. | Accepted |
| D-014 | Money in paise is stored as a MongoDB double that must be a safe integer (`Number.isSafeInteger`), validated in the schema. Never Int32. | Int32 tops out at about ₹2.14 crore, which annual reports exceed. Doubles hold integers exactly up to 2^53. | Accepted |
| D-015 | Event date = `eventDate` (`YYYY-MM-DD`, Asia/Kolkata calendar date) + `startTime`/`endTime` (`HH:mm` local) + derived UTC `startsAt`/`endsAt`. If `endTime <= startTime` the event ends the next day (`overnight: true`). | §4.2 and BME-04 (after-midnight events). | Accepted |
| D-016 | Readable numbers come from `counters` keyed `businessId:kind:year`, where the year is the Asia/Kolkata calendar year at creation. Quotation revisions reuse the quotation number with `-R<n>`. Numbers are never reused (a voided record keeps its number). | §4.4. | Accepted |
| D-017 | Pricing configuration version = `cateringConfigVersions.versionNo` + the business's `pricingRevision` counter, written as `C<versionNo>.P<revision>`. Every pricing write (service rules, dish surcharges, components, zones, discounts, tax) bumps `pricingRevision` and audit-logs the old values. Snapshots and quotation revisions store the resolved rates they used. | Satisfies "each result includes the configuration version" without copying the whole catalogue on every change. | Accepted |
| D-018 | Refunds are rows in `payments` with `type: "refund"` and a `refundKind`. Vendor payments live in `vendorPayments`. | One place for customer money in and out; vendor money is kept apart (PAY-07). | Accepted |
| D-019 | Vendor quotations are embedded in the assignment (`vendorAssignments.quotes[]`, one entry per revision). | Small, always read with the assignment. | Accepted |
| D-020 | Customer change requests (guest count, menu, services) live in `changeRequests`. The owner answers with a quotation revision of kind `change_order`; acceptance writes a new `bookingSnapshots` document (`seq + 1`) and never touches older ones. | IMP-07 and WF-06. | Accepted |
| D-021 | Vendor portfolio items live in `vendorPortfolioItems`, not in `galleryItems`. | The gallery shows only the business's own real events (GAL-04); vendor work is a different claim. | Accepted |
| D-022 | Team, FAQ, "why choose us" statements, About text and policies are keyed documents in `siteContent`. Public "Service Areas" are `serviceZones` with `showPublicly: true`. | Small bounded lists; one source of truth for areas and transport zones. | Accepted |
| D-023 | A "saved package" is the customer's own customised copy (an `events` document with `kind: "package"`). The Budget Planner's allocations are embedded in the event plan. | Avoids extra collections that duplicate the same thing. | Accepted |
| D-024 | Seed data for development carries `isDemo: true`. The seed script refuses `APP_ENV=production`, public queries add `isDemo: false` in production, and `pnpm check:production` fails if any demo row exists. The business record and catalogue structure (categories, slabs, sample menu without prices, themes, event types) are **not** demo data: they are real starting data. | §0.4 and the seeding requirements in SRV-01, MENU-04, PKG-02 and §14.8. | Accepted |

## Pricing and finance interpretation

| ID | Decision | Reason | Status |
|---|---|---|---|
| D-030 | Slot counting: a slot counts as one item if its chosen dish counts toward the slab. For "served as alternatives", it counts once if **any** served option counts, and the highest premium surcharge among the options applies. | MENU-02. | Accepted |
| D-031 | Live-counter dishes are always charged through their own counter rule, whatever the catering type. The COMPLETE type's inclusion of "additional counters" is the **default** component setting, which the owner can change. | Test case 8 charges a fuchka counter on Complete, which contradicts the type description unless the description is only a default. | Accepted |
| D-032 | Package difference lines: menu step → "Menu price difference"; premium-dish step and catering-type step → two labelled sub-lines under "Upgrade cost"; guest step → "Additional guest cost", which can be negative and is then labelled "Guest count change"; services → added or removed lines. | §9.6 fixes the step order but its line list has no premium line. Case 13 calls the type change "upgrade". | Accepted |
| D-033 | A package's special per-plate rate is stored as `perPlateOffsetPaise` = special rate − engine rate at the base set, computed when the owner saves the package against the current configuration. The offset is added per plate in both the base and the customised engine runs. | §9.6. | Accepted |
| D-034 | Tax is calculated on the discounted amount. Gross price = pre-discount lines + tax on the discounted base, so Agreed = Gross − Discount holds. When GST is on, a price-reduction refund is split between base and tax in the same ratio as the snapshot. | Keeps every §16.2 definition consistent when GST is enabled. | Accepted |
| D-035 | For a cancelled booking, the net-profit formula's "gross price" term is the cancellation charge kept, with discount 0. | Matches the cross-check formula and the cancellation test in §16.2. | Accepted |
| D-036 | Rounding: each line is rounded to the nearest paisa (half away from zero); only the final total is rounded to the nearest rupee (half up), shown as a "Rounding" line when non-zero. | §4.3. | Accepted |
| D-037 | Food tasting charge: if the "deduct from final bill" setting is on, the charge is recorded as a customer payment (`kind: "tasting"`) that counts toward the booking's received amount. If it is off, the charge is a fee line on the booking case (`fees[]`), added to the agreed price and therefore to revenue; for a case that never confirms, it is kept like a cancellation charge. | §16.2 does not cover tasting charges; this keeps one revenue definition. Confirm with Q-5. | Proposed |
| D-038 | Cancellation charge: the owner keeps an optional policy table (days before the event → % of the agreed price) that **suggests** a charge; the owner always confirms or edits the amount when approving a cancellation. | The spec needs a cancellation charge but never says how it is set. Confirm with Q-3. | Proposed |
| D-039 | GST is a display line only (rate, inclusive or exclusive). Quotations and receipts are not GST tax invoices: no GSTIN, SAC codes or CGST/SGST split. When GST is on, the receipt says "This is not a tax invoice". | A GST-registered business needs compliant invoices, which the spec does not ask for. Confirm with Q-4. | Proposed |

## Routing, UI and behaviour

| ID | Decision | Reason | Status |
|---|---|---|---|
| D-040 | Builders (event wizard, menu builder, package customiser, catering-only and single-service booking) live in the `[locale]/(builder)` route group under `/[locale]/build/...`. They work without an account and keep a local draft; the customer panel's navigation links to them. | PUB-07 says the wizard works without an account; one route serves both visitors and customers. | Accepted |
| D-041 | The customer panel's "All Services", "Packages" and "Gallery" are panel routes that render the same module components as the public pages inside the panel shell. | Keeps the panel's navigation without duplicating code. | Accepted |
| D-042 | Auth routes: `/[locale]/login`, `/[locale]/vendor-login`, `/[locale]/register`, `/[locale]/vendor-register`, `/[locale]/forgot-password`, `/[locale]/verify-email`, `/[locale]/invite/[token]`. Owner: `/admin/sign-in` and `/admin/two-factor`, `noindex`, never linked. | PUB-18 lists separate customer and vendor login links; ACC-05. | Accepted |
| D-043 | Owner panel mapping of the overlapping §15.1 items: **Pricing Management** = service pricing rules overview, discounts, service zones, tax, version history. **Catering Management** = catering types, component matrix, dishes and dish categories. **Catering Pricing Manager** = item and guest slabs, rate grid, test calculator. Site content, team, FAQ and policies sit under **Business Profile**. Food tastings sit under **Bookings**. The translation gaps report sits under **Settings**. | Gives every one of the 30 items a clear job. | Accepted |
| D-044 | Print pages under `/print` take their language from the record (the customer's language); the owner can preview the other language with `?lang=`. | §17.2 and §19.5: documents follow the recipient's language. | Accepted |
| D-045 | The component gallery lives at `/[locale]/dev/components` and returns 404 when `APP_ENV=production`. The brand preview stays at `/admin/brand-preview` (development only until owner sign-in exists in Phase 2, then owner only). | The 1C acceptance check needs the gallery in both languages. | Accepted |
| D-046 | Owner panel text is written inline in English. Public, auth, customer, vendor, builder, print and email text all goes through `messages/{en,bn}/*.json`. | §1.3: the admin is English only. | Accepted |
| D-047 | 3D is used only in the landing hero. No second 3D moment is planned. | §5.5 allows "at most one" more; §5.7 forbids Three.js in panel bundles. | Accepted |
| D-048 | RSVP and shared-link "Opened" status is recorded by a client-side POST after the page renders, ignoring prefetch requests (`Sec-Purpose`/`Purpose: prefetch`) and known link-preview bots. Never on GET. | WhatsApp and other apps fetch links to build previews, which would mark links "Opened" falsely (RSVP-06, §0.4). | Accepted |
| D-049 | "Saved" appears only after the server acknowledges a `clientRev`. Builders keep Redux state mirrored to `localStorage` under versioned keys until then. A guest draft is uploaded and claimed after sign-in or sign-up. | BME-01, MB-06, §19.4. | Accepted |
| D-050 | Server actions return `Result<T>` = `{ ok: true, data } \| { ok: false, error: { code, messageKey, fieldErrors? } }`. They throw only for unexpected faults, which error boundaries catch. | Forms can keep input and show translated, field-level messages. | Accepted |

## Platform, performance and security

| ID | Decision | Reason | Status |
|---|---|---|---|
| D-060 | Caching uses Next 16 Cache Components (`"use cache"`, `cacheLife`, `cacheTag`; owner mutations call `updateTag`/`revalidateTag`). Public data is cached by tag; panel and personal data is never put in a shared cache. Exact API names are verified against the installed docs in Phase 1B. | §7 says public pages are cached and refresh when the owner changes content. | Accepted |
| D-061 | CSP is split. Cached public pages send a CSP without nonces (`script-src 'self' 'unsafe-inline'`, no `unsafe-eval`, strict `object-src`, `base-uri`, `frame-ancestors` and connect/img/frame allowlists for Cloudinary and Google Maps). Authenticated panels, which are dynamic anyway, use a nonce-based strict CSP set in `proxy.ts`. | Next.js nonces force dynamic rendering, which conflicts with cached public pages (SEC-06). | Accepted |
| D-062 | Next.js's own disposable cache (`.next/cache`) is allowed at runtime. The "no runtime disk writes" rule covers application data: uploads, generated files, logs. The Docker image can use an in-memory cache handler. | Host-neutral without fighting the framework. | Accepted |
| D-063 | Images are served from Cloudinary through a custom `next/image` loader (or `unoptimized` with pre-generated sizes for local storage). Vercel image optimisation is not used. | Host-neutral and avoids Vercel image quotas. | Accepted |
| D-064 | Asset import uses `sharp` (rotate, strip metadata, AVIF/WebP sizes, blur placeholder). HEIC files go through `heic-convert` when it can decode them; otherwise they are listed as "needs converting". | Prebuilt `sharp` cannot decode HEIC (HEVC). | Accepted |
| D-065 | Email outbox: the `emailLog` row is written inside the action's transaction; sending happens after commit (Next `after()`). Failures stay `failed`, the daily job retries them, and the owner can resend. | "A failed email never breaks the action that caused it." | Accepted |
| D-066 | One MongoDB-backed rate limiter (`rateLimits` with a TTL index) serves our actions and is plugged into Better Auth as its `customStorage`. | One mechanism, as SEC-04 requires. | Accepted |
| D-067 | No Better Auth cookie cache: every server check reads the session from the database, and blocking a user deletes all of that user's sessions. | SEC-11: blocked users are signed out at once. | Accepted |
| D-068 | Sign-up and password reset go through our own server actions that always return the same response. If the email already exists, that address receives a "you already have an account" email instead. | SEC-05. Better Auth's default sign-up error reveals that an account exists. | Accepted |
| D-069 | Polling endpoints (`/api/poll/*`) are `no-store` route handlers that take `since` and return `{ changed: false }` cheaply using an `updatedAt`/`createdAt` index. | §17.4 and the Atlas free-tier operation limit. | Accepted |
| D-070 | Dish search (MB-01) runs in the browser over the cached public dish list, using Bengali, English and `searchKeywords` (Latin spellings) with simple normalisation. | A few hundred dishes; avoids database regex scans. | Accepted |
| D-071 | Owner global search (ADM-07) uses indexed normalised fields: `phoneDigits`, `nameLower` (prefix), and exact or prefix matches on enquiry, booking, quotation and receipt numbers. | Atlas free-tier limits; no collection scans. | Accepted |
| D-072 | UPI: `upi://pay?pa=<id>&pn=<name>&am=<amount>&cu=INR&tn=<booking number>`. `docs/SETUP.md` recommends a business (merchant) UPI ID. | Some UPI apps block or warn on pre-filled amounts sent to personal UPI IDs. | Accepted |
| D-073 | Quick quote (Phase 3) creates an `enquiries` row and a booking case at `ENQUIRY_SUBMITTED` through the enquiries service. Phase 6 adds the frozen builder selection; Phase 7 adds the full state machine. | PUB-14 needs a "real enquiry" two phases before the enquiry inbox. | Accepted |
| D-074 | Date availability (BME-05) is built in Phase 6: blocked dates and a simple count of confirmed bookings per day. Phase 7 adds the owner's capacity warnings and settings screen (IMP-12). | Phase 6 must show "Please check with us for this date". | Accepted |
| D-075 | The coverage checker `scripts/check-coverage.mjs` (added in Phase 1B, run by `pnpm check:coverage`) fails if any ID in requirements.md is missing from docs/COVERAGE.md or a row has no phase. | Keeps COVERAGE.md honest across sessions. | Accepted |

## Added during Phase 1B

| ID | Decision | Reason | Status |
|---|---|---|---|
| D-076 | Tooling pins beyond D-004: `eslint` **10.17.0**, `eslint-plugin-jsx-a11y` 6.10.2, `@types/node` **24.19.5** (matches the Node 24 runtime, not the newest types), `prettier` 3.10.3, `tsx` 4.23.16, `fast-check` 5.0.1 (import as `* as fc`). `eslint-plugin-react`, `-jsx-a11y` and `-import` still list ESLint ≤ 9 as peers, so `pnpm.peerDependencyRules.allowedVersions` accepts 10 for them. `@parcel/watcher` and `@swc/core` build scripts are ignored (next-intl's optional message extractor, unused). | ESLint 9 is out of support ("no longer supported" on npm); the installed Next 16.5 docs state `eslint-config-next` supports ESLint 10 since 16.4.0. | Accepted |
| D-077 | Layout structure: `app/[locale]/layout.tsx` is the root layout for every `/en`, `/bn` page; `/admin` (Phase 1C) and `/print` (Phase 7) have their own root layouts; there is no `app/layout.tsx`. Unmatched URLs use `app/global-not-found.tsx` (`experimental.globalNotFound`), unknown paths under a locale use `[locale]/[...rest]` → `[locale]/not-found.tsx`. `lib/i18n/request.ts` reads the locale with `next/root-params` (next-intl's `requestLocale` is deprecated) and falls back to an explicit `locale` override for actions, route handlers and print pages. `cacheComponents` and `partialPrefetching` are on from Phase 1. Error boundaries use the Next 16 `retry` prop. | Matches the installed Next 16.5 and next-intl 4.17 APIs; avoids migrating caching later. | Accepted |
| D-078 | Mongoose settings: `strictQuery: "throw"`, every schema `strict: "throw"`, `transactionAsyncLocalStorage: true` (queries inside `withTransaction()` join it without passing a session), `autoIndex: true`. `sanitizeFilter` is **not** enabled globally, superseding that line in ARCHITECTURE §10: it rewrites legitimate operator filters (`$in`, `$gte`) unless each is wrapped in `trusted()`. Injection is prevented because every browser input is parsed by Zod into plain types before it reaches a filter, and unknown filter paths throw. Models are registered through `defineModel<Doc>()` (`lib/db/model.ts`) so documents are typed with the base-plugin fields. | Safe without making every query error-prone. | Accepted |
| D-079 | Starting settings, for the owner to review in Settings (Phase 2's setup guide lists them): quotation validity 7 days, default advance 30%, minimum notice 3 days, no daily event cap, GST off (A-7), AI 5 per customer per day and 100 per day in total, referral off, no tasting charge and not deducted, no cancellation tiers. The business's phone, WhatsApp, email, address and UPI ID start empty. | The spec names these settings but no values; contact details must not be invented (§0.4). | Accepted |
| D-080 | `pnpm db:local` runs a single-node replica set from the MongoDB binary that mongodb-memory-server already downloads, with data in git-ignored `.local-db/`. Development can use it instead of Atlas. Production always uses Atlas. The browser tests (`scripts/e2e-server.ts`) start their own throwaway replica set, seed the business, build, and serve on port 3100 with `APP_ENV=test`, so `pnpm e2e` needs no accounts. | Transactions need a replica set; a fresh clone should run with three settings and no installs. | Accepted |
| D-081 | The storage interface, the local provider and `/api/dev-storage` are built in Phase 1. The **Cloudinary provider** is written in Phase 2, task 2.11, together with signed browser uploads (SEC-07) and `/api/files/[assetId]`. Until then `STORAGE_PROVIDER=cloudinary` stops with a clear message instead of pretending to work. | Nothing uploads files before Phase 2, and the provider's upload, signed-link and delete calls are best written and checked together with the upload flow. | Accepted |
| D-082 | Instrumentation (`src/instrumentation.ts`) validates the environment when the server starts (skipped during `next build`). `/api/health` returns only `status`, `database` and timing, never configuration or versions. Playwright fixtures fail a test on any console error, except a 404 the test itself declares (a not-found page). | HOST-05; health checks must not leak details; a deliberate 404 is not an error. | Accepted |

---

## Assumptions to confirm with the client (requirements §22)

Remind the user at the end of Phases 4, 7 and 8. Build with these defaults until the client answers.

| ID | Assumption | Default built | Client answer |
|---|---|---|---|
| A-1 | Food + Serving rate already includes serving, unless the owner chooses separate charging. | Included | Unconfirmed |
| A-2 | Premium dishes add a surcharge per plate on top of the slab rate. | Yes | Unconfirmed |
| A-3 | Water, papad and paan masala count toward the slab unless the owner switches them off. | Count | Unconfirmed |
| A-4 | Only one automatic discount applies at a time. | One (the best) | Unconfirmed |
| A-5 | A booking counts as revenue in the month of its event, after completion. | Yes | Unconfirmed |
| A-6 | Referral and commission rules as in ADM-05 and FIN-03. | As written | Unconfirmed |
| A-7 | GST is off until the owner turns it on. | Off | Unconfirmed |

## Open questions for the user

Asked in Phase 1A. Until answered, the "Default" column is what gets built.

| ID | Question | Default | Answer |
|---|---|---|---|
| Q-1 | §15.2 gives a booking ID at enquiry time, so most `SD-BK` numbers would belong to enquiries that never book, leaving gaps in the booking sequence. Should `SD-BK-...` be assigned only when the case is **Confirmed** (enquiries show `SD-ENQ-...` until then)? | As written in the spec: assigned at submission | Pending |
| Q-2 | The project sits inside OneDrive. Syncing `node_modules`, `.next` and test database binaries is slow and often causes file-lock (EPERM) errors on Windows. Move it to a plain folder such as `C:\dev\sd-mocktail` before Phase 1B? | Stay; exclude heavy folders if problems start | Pending |
| Q-3 | How is a cancellation charge decided? | D-038: policy table suggests it, owner confirms | Pending |
| Q-4 | Is GST a display line only, or does the client need GST tax invoices? | D-039: display only | Pending |
| Q-5 | How should food tasting charges be accounted for? | D-037 | Pending |

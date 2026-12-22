# Phase 1: Plan, foundation and brand

Status is tracked in `docs/PROGRESS.md` (source of truth).
Prerequisites: none.
Read (requirements.md): all of it, once (done in 1A). For 1B/1C sessions: §0, §3, §4, §5, §6, §19.5, §23 Phase 1, Appendix A.
Also read: `docs/ARCHITECTURE.md` §2–3, §9, §12; `docs/DESIGN-SYSTEM.md` (for 1C); `docs/DECISIONS.md`.
Skills: `frontend-design`, GSAP and Three.js skills (installed in 1B.1) for 1C.

---

## 1A. Plan the whole application (no application code)

- [x] 1A.1 Check toolchain and current package versions → `docs/DECISIONS.md` D-002…D-006
- [x] 1A.2 `docs/ARCHITECTURE.md`: structure, layers, route map for all four areas, data flows, caching, errors, §4.5 future page
- [x] 1A.3 `docs/DATA-MODEL.md`: every collection, fields, relations, indexes, size estimates
- [x] 1A.4 `docs/DESIGN-SYSTEM.md`: direction, tokens, type, motion, components, four text sketches
- [x] 1A.5 `docs/COVERAGE.md`: every ID and numbered feature assigned to a phase
- [x] 1A.6 `docs/DECISIONS.md`, `docs/PROGRESS.md`, `docs/phases/phase-1.md` … `phase-10.md`
- [x] 1A.7 `CLAUDE.md` and `.claude/skills/phase/SKILL.md` (Appendix A)
- [x] 1A.8 `git init` and commit `phase-1: planning documents (1A)`
- [x] 1A.9 **STOP**: user approval of the summary (structure, data model, design direction, risks). Approved 2026-12-22 ("start phase 1"); Q-1…Q-5 not answered, so the recorded defaults are built.

## 1B. Foundation

- [x] 1B.1 Install agent skills (§3.2) and commit them. Read each before relying on it. Files: `.claude/skills/*`, `skills-lock.json` (8 GSAP, 17 Three.js, frontend-design; markdown only, no scripts)
  - `npx -y skills add greensock/gsap-skills --agent claude-code -y`
  - `npx -y skills add cloudai-x/threejs-skills --agent claude-code -y`
  - `npx -y skills add anthropics/skills --skill frontend-design --agent claude-code -y`
- [x] 1B.2 Repo basics. Files: `.gitignore` (node_modules, .next, .env*, `assets/**` except README/.gitkeep, `.local-storage/`, coverage, playwright output), `.gitattributes` (LF; already added in 1A, extend if needed), `.editorconfig`, `.nvmrc` (24), `README.md` (short, points to docs/SETUP.md)
- [x] 1B.3 Scaffold Next.js 16.5.x App Router + TypeScript 6.0.3 strict + Tailwind 4 + `src/` layout, without the example page content. Files: `package.json`, `next.config.ts`, `tsconfig.json`, `postcss.config.mjs`, `src/app/layout.tsx`, `src/app/globals.css`
- [x] 1B.4 Pin **exact** versions (D-004; re-check patches); `packageManager: "pnpm@10.28.1"`; `pnpm.overrides.mongodb = "7.9.1"` (D-003); verify `pnpm why mongodb` shows one version and `typescript` is 6.0.3. Files: `package.json`, `pnpm-lock.yaml`
- [x] 1B.5 Scripts: `dev`, `build`, `start`, `lint` (ESLint CLI, D-005), `typecheck` (`tsc --noEmit`), `test` (vitest run), `test:watch`, `e2e` (playwright), `format`, `seed`, `check:coverage`. Later phases add `owner:create`, `owner:reset` (2), `assets:import` (3), `backup`, `restore` (8), `check:production` (10). Do not add scripts that do nothing yet.
- [x] 1B.6 ESLint flat config with layer zones (ARCHITECTURE §3): `core/` import bans; writes only in `service.ts`; no models in pages/actions; `jsx-a11y`. Files: `eslint.config.mjs`
- [x] 1B.7 Environment validation (§3.5, D-008): Zod schema, readable startup errors, dev needs only `MONGODB_URI`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`; production refuses console email and local storage. Files: `src/lib/env.ts`, `.env.example` (every variable commented, plus `APP_ENV`), `src/lib/env.test.ts`
- [x] 1B.8 Limits config. Files: `src/config/limits.ts`
- [x] 1B.9 Core utilities with tests: money (paise, rounding D-036, `₹1,14,000` formatting, Western digits), dates (Asia/Kolkata, event date model D-015, overnight), IDs (formats §4.4), errors (`AppError` codes), result type (D-050), audit diff (changed fields only), permissions map (roles fixed). Files: `src/core/{money,dates,ids,errors,result,audit,permissions,validation}.ts` + `*.test.ts`; also `src/lib/sanitize.ts` (SEC-08) and `src/lib/demo-guard.ts`
- [x] 1B.10 Database: cached Mongoose connection for serverless, `withTransaction()` helper, base plugin (common fields, `version`, `archivedAt`, `isDemo`), `scoped()` helper (businessId + production demo filter). Files: `src/lib/db/{mongoose,transaction,base-plugin,scoped,versioned,model}.ts` (D-078)
- [x] 1B.11 System module: `counters` (atomic `$inc` inside transaction), `idempotencyKeys`, `auditLogs` models + services; `businesses` and `settings` models (business module) so the seed can create the one business. Files: `src/modules/system/*`, `src/modules/business/*`
- [x] 1B.12 Test setup: Vitest config, `mongodb-memory-server` **replica set** global setup, transaction test (commit and rollback across two collections), counter test (concurrent increments, no reuse), scoped test. Files: `vitest.config.mts` (projects unit + integration), `tests/setup/*`, `tests/integration/{transaction,counters,scoped,system}.test.ts`
- [x] 1B.13 Seed script: creates the business + settings (not demo), refuses `APP_ENV=production` for demo data (D-024). Files: `scripts/seed.ts`
- [x] 1B.14 Translations: next-intl 4 routing (`en`, `bn`, always prefixed), request config, `src/proxy.ts` matcher excluding `/admin`, `/print`, `/api`, static files; message files per area with identical keys; key-parity test; formatters (`en-IN` money; `bn-IN-u-nu-latn` dates). Files: `src/lib/i18n/*`, `src/proxy.ts`, `messages/{en,bn}/*.json`, `tests/i18n/keys.test.ts`
- [x] 1B.15 Storage interface (`local` | `cloudinary`), local writes to git-ignored `.local-storage/` served by `/api/dev-storage/[...key]` (404 in production). Email interface (`console` | `smtp` | `resend`), console prints OTPs. Both refused in production via env. The Cloudinary provider itself moves to task 2.11 (D-081). Files: `src/lib/storage/*`, `src/lib/email/*`, `src/app/api/dev-storage/[...key]/route.ts`, tests
- [x] 1B.16 Health route. Files: `src/app/api/health/route.ts`
- [x] 1B.17 `/assets` folders (§6 tree) with `.gitkeep` and a simple-language `README.md` (what goes where, `info.json` example, consent, keep a backup). Files: `assets/**`
- [x] 1B.18 Docker: multi-stage `Dockerfile` (standalone output when `BUILD_STANDALONE=1`), `.dockerignore` (excludes `assets/`), `.vercelignore` (excludes `assets/`). Files: `Dockerfile`, `.dockerignore`, `.vercelignore`, `next.config.ts`. Note: Docker Desktop was not running, so `docker build` has not been run yet; Phase 10 builds and runs the image (HOST-03).
- [x] 1B.19 Playwright config: projects 360/768/1440 × en/bn; fails on console errors and horizontal scroll; smoke test on a placeholder locale home page. Files: `playwright.config.ts`, `e2e/smoke/*.spec.ts`, `e2e/helpers/*`
- [x] 1B.20 Coverage checker (D-075). Files: `scripts/check-coverage.mjs`
- [x] 1B.21 `docs/SETUP.md`: plain steps for a clean clone (Node 24, pnpm, `.env.local` with three values, Atlas free cluster or local MongoDB, `pnpm seed`, `pnpm dev`, tests), accounts list, environment variables, deployment (Vercel; Docker); **Vercel Hobby is non-commercial**, so a live business site needs Pro or another host; at least two alternatives checked at the time (e.g. Render, Railway, Fly.io, a VPS with Docker). Note Windows/OneDrive caveats (Q-2). Files: `docs/SETUP.md`

## 1C. Brand and design system

- [x] 1C.1 Fonts: Tiro Bangla + Anek Bangla via `next/font/google`, subsets `bengali` + `latin`, preload only first-screen weights; check Anek Bangla `tnum`, otherwise choose a tabular companion and record a decision. Files: `src/lib/fonts.ts`, `src/app/[locale]/layout.tsx`
- [x] 1C.2 Tokens in Tailwind 4 `@theme` (colours, semantic colours, radius by role, spacing, motion durations/easings, `:lang(bn)` line heights, no negative tracking) + contrast test for every text pairing in DESIGN-SYSTEM §2.2. Files: `src/app/globals.css`, `src/components/brand/tokens.ts`, `tests/design/contrast.test.ts`
- [x] 1C.3 Logo: three original SVG options (DESIGN-SYSTEM §4.1), each with full lockup, mark, one-colour, Bengali and English wordmarks; favicon set, app icons, 1200×630 share image (option 1 default). Files: `src/components/brand/logo/*`, `public/brand/*`, `src/app/icon.svg`, `src/app/apple-icon.png`, `src/app/opengraph-image.*`
- [x] 1C.4 `/admin/brand-preview` showing the three options on forest and ivory, small sizes, one-colour; development only (404 in production until Phase 2 adds owner auth). Files: `src/app/admin/brand-preview/page.tsx`
- [x] 1C.5 Alpona ornament set (original paths): `MeniscusEdge`, `AlponaDivider`, `AlponaCorner`, `AlponaFrame`, `AlponaRosette`, `PourLine`. Files: `src/components/brand/alpona/*`
- [x] 1C.6 Category illustrations (12 services, 17 dish categories, 6 event types; simple line style) or a documented first set + plan for the rest in Phase 3/4. Files: `src/components/brand/illustrations/*`. Done as: 6 event types + README plan; services and themes in task 3.1b, dishes in task 4.5b.
- [x] 1C.7 shadcn/ui init and full restyle of base components (DESIGN-SYSTEM §6.1): buttons, inputs, selects, combobox, phone and money inputs, date and time pickers, dialogs (confirm, reason), drawers/sheets, ResponsiveTable (cards under 768), tabs, toasts, stepper, badges/status pills, timeline, skeleton, empty and error states, help tip, file upload shell. Files: `components.json`, `src/components/ui/*`
  - Done: 27 shadcn primitives generated then rewritten to the tokens; custom PhoneInput, MoneyInput, DatePicker/DateRangePicker/TimePicker (LocalDate strings, Asia/Kolkata, bn months with Western digits), Field (label + help + error wiring), ConfirmDialog/ReasonDialog (await the server, stay open on failure), Sheet on the Dialog primitive (right/left/bottom), MoreSheet, SegmentedControl, StatusPill, Timeline, Stepper, ResponsiveTable, EmptyState/ErrorState, HelpTip (popover, works on touch), FileUpload shell (caller supplies `upload`; wired in 2.11), SearchInput/FilterBar, Pagination (real links), Breadcrumb, Avatar (grapheme initials), PageHeader. Labels in the new `ui` namespace (en + bn). 17 jsdom tests in `src/components/ui/ui.test.tsx` (D-085).
- [x] 1C.8 Domain display components: `PriceDisplay` (paise, POR, PARTIAL "+ items on request", animated), `PriceSummaryBar` shell, `LanguageSwitch`. Files: `src/components/ui/price/*`
  - Done: `PriceView` DTO type (PRICED / PARTIAL with named items / ON_REQUEST), `PriceDisplay` (sizes, from / per-plate framing, estimate label, animated through `NumberCounter`, polite announcement of the final value only), `PriceBreakdown` (missing line says On request, never ₹0), `PriceSummaryBar` (fixed bar + bottom sheet under 768 px, sticky side card above; pages add bottom padding under 768 px), `LanguageSwitch` restyled (44 px, icon, ivory on dark). `NumberCounter` and `useReducedMotion` were built here because the price needs them (1C.9 adds the rest). 9 tests in `price.test.tsx` (D-086).
- [x] 1C.9 Motion helpers: GSAP registration, `useReducedMotion`, `Reveal`, `StaggerGroup`, `NumberCounter` (aria-live), `PageTransition` (≤250 ms), `PourLineDraw`, `splitWords` (Intl.Segmenter, never characters) + tests. Files: `src/components/motion/*`
  - Done: `gsap.ts` (useGSAP + CustomEase registered once; `sd-out` and `sd-pour` eases and durations matching the CSS tokens), `useReducedMotion`, `observeOnce` / `useInViewOnce`, `Reveal` and `StaggerGroup` (server HTML visible, only below-the-fold content animates, opacity + transform only, nothing hidden from screen readers), `PageTransition` (220 ms, skips the first page of a visit), `PourLineDraw`, `splitWords` / `SplitWords` (Intl.Segmenter words, punctuation and danda kept on the word), `loadScrollTrigger` (lazy, refresh after fonts and load; for Phase 3), `NumberCounter` (1C.8). 9 tests in `motion.test.tsx` incl. the §18.3 string; a design rule forbids character splitting. ESLint's write rule no longer flags `Object.create` / `CustomEase.create` (D-087).
- [x] 1C.10 Component gallery at `/[locale]/dev/components` (404 in production) showing every component and state in both languages, including the Bengali conjunct test string from §18.3. Files: `src/app/[locale]/dev/components/page.tsx`, `messages/*/dev.json` if needed
  - Done: 11 sections (type incl. the §18.3 string and tabular digits, buttons on light and forest, every field type, status, overlays, navigation and progress, tables and page parts, prices incl. the summary bar, motion, brand, upload). All text in `dev.gallery` (en + bn). Sample actions say so in a toast; demo dialogs wait one second and save nothing; the upload demo checks type and size and then says uploading arrives in Phase 2. `today` is read per request inside Suspense (`connection()`). Unused `common.price` keys removed (`ui.price` is the one source). `PageHeader` gained `level`.
- [x] 1C.11 Playwright screenshots of the gallery at 320, 360, 768, 1024, 1440 in en and bn; no console errors; no horizontal scroll; look at them and fix the weakest three things. Files: `e2e/visual/components.spec.ts`
  - Done: screenshots at 320/360/768/1024/1440 in en and bn (`e2e/.screenshots/components-*.png`); checks: 11 sections, no sideways scroll, no console errors, tabular digit widths equal, every target ≥ 44 px in a touch context, axe WCAG 2.2 AA clean, dialog opens and closes by keyboard with focus returned, entrances end fully visible. Reviewed by eye. Weakest three fixed: loading buttons looked disabled (now full colour; label kept for screen readers, which axe caught), pagination wrapped on phones and in narrow cards (now sized by container queries), long PARTIAL totals were squeezed beside their label in the breakdown (now stacked). Full suite 51 passed, 21 skipped by design (D-088).

## Acceptance (§23)

- [x] App runs from a clean clone by following `docs/SETUP.md` (test it in a fresh folder).
  - Done 2026-12-23: fresh clone of 380f41f in a temp folder; `pnpm install` (53 s), `pnpm db:local` on another port, `.env.local` from `.env.example` with three values, `pnpm seed` twice (second run changed nothing), `pnpm dev`: `/en`, `/bn`, both galleries, `/admin/brand-preview` 200, `/api/health` `database: ok`, `/` redirects. Then `pnpm build` and `next start` with `APP_ENV=production` (placeholder SMTP and Cloudinary values): dev pages, gallery and `/api/dev-storage` 404, public pages 200. Found and fixed: the share image URL ignored `APP_URL` (D-089); SETUP now gives the real MongoDB download size.
- [x] Component gallery works in both languages at 320–1440 px.
  - Done: `e2e/visual/components.spec.ts` (1C.11). Touch-target check now skips the hidden native inputs Radix adds for forms (they cannot be tapped or focused); it failed once on them in the gate run and passed 3/3 after.
- [x] Money, date and ID tests pass. (`src/core/money.test.ts`, `dates.test.ts`, `ids.test.ts`)
- [x] Transaction test passes on a memory replica set. (`tests/integration/transaction.test.ts`, `counters.test.ts`; 43 tests across these five files)
- [x] Phase gate (§0.3): `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` pass; screens checked in Playwright at 360/768/1440 in en and bn; `docs/COVERAGE.md` and `docs/PROGRESS.md` updated.

## Notes for this phase

- No admin auth exists yet: `/admin/brand-preview` must 404 when `APP_ENV=production` (D-045).
- Do not create empty placeholder pages for later phases (no dead links).
- Record any version deviation from D-004 as a new decision.

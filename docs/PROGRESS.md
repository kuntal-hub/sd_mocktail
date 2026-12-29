# Progress

| Phase | Name | Status | Date | Commit |
|---|---|---|---|---|
| 1 | Plan, foundation and brand | DONE | 2026-12-23 | phase-1: clean-clone test and phase gate (acceptance) |
| 2 | Accounts, roles and shells | DONE | 2026-12-25 | phase-2: phase gate (acceptance) |
| 3 | Public website | DONE | 2026-12-26 | merge: loading speed of the public website (wave 3, p3) |
| 4 | Catalogue and pricing engine | DONE | 2026-12-26 | merge: public website (wave 1, p3) |
| 5 | Menu builder and packages | DONE | 2026-12-26 | merge: menu builder and packages (wave 2, p5) |
| 6 | Event builder and customer panel | DONE | 2026-12-26 | merge: event builder and customer panel (wave 4, p6) |
| 7 | Quotations, bookings and vendor panel | DONE | 2026-12-26 | merge: quotations, bookings and vendor work (wave 3, p9) |
| 8 | Payments, expenses and accounts | DONE | 2026-12-26 | phase-8: phase gate (acceptance) |
| 9 | Customer attraction features | DONE | 2026-12-27 | phase-9: customer attraction features and phase gate (acceptance) |
| 10 | Hardening, full testing and launch | NOT STARTED | | |

Status values: `NOT STARTED`, `IN PROGRESS`, `DONE` (phase gate passed, §0.3), `BLOCKED`.

## Current phase
**Phase 9 is done** (2026-12-27), on `main`. Nothing is in progress.

**Demo on Vercel** (2026-12-28, asked for by the user before Phase 10): https://sd-mocktail.vercel.app, project `sd-mocktail` on the Hobby plan, live database `sd_mocktail` on Atlas in Mumbai with `pnpm seed` run once, Cloudinary cloud `d4dc4a5s`, email through Zoho (`smtp.zoho.in`). The values are in the git-ignored `.env.vercel`. Phase 10 is still to be done.

Next step: **Phase 10**. The new design of the home page (below) is not part of a phase.

### Open work, in this order
1. **New design of the home page and the other public pages of Phase 3: done (2026-12-29).** Home: a turning 3D stage, a 3D thali, a
   street of arches and booking steps, with GSAP and three.js (D-319 to D-322, DESIGN-SYSTEM.md §5.3). The other pages: a 3D object at the
   top and drawn objects in the lists (D-323 to D-325, `docs/PAGES-REDESIGN.md`). The glass is removed. Then made to fit every screen shape and to move more smoothly
   (D-326 to D-329, `e2e/site/shapes.spec.ts`). Still open: Packages and the event builder are missing from the top
   menu (PUB-18). Browser tests: stop the development server first (memory), and never reuse a build (`E2E_SKIP_BUILD`) after a run
   that was stopped: its cache keeps that run's reviews, whose photos the next database does not have.
2. **Phase 8** is done (2026-12-26). How it works and why: D-270 to D-283, `docs/DATA-MODEL.md` §8 "As built in Phase 8".
3. **Phase 9** is done (2026-12-27). Guests, reply links and family (9.5, 9.9): D-284 to D-293. Timeline (9.6): D-294 to D-297. Reviews (9.11): D-298 to D-301. Tracker (9.10): D-302 to D-304. Comparison (9.8): D-305 to D-308. Food tasting (9.7): D-309 to D-311. Design studio (9.1, 9.2): D-312 to D-317.
4. **Phase 10.** The table "Known gaps" below, then the full tests and the launch.

How each part works and why: `docs/wave/*.md`, one file for each part of the parallel build.
Blocked by: nothing.

## Phase 2 (DONE 2026-12-25)
Done: planning read, the user's answers recorded (D-091), packages added (better-auth, react-hook-form, @hookform/resolvers, cloudinary, qrcode).
2.3 done: MongoDB rate limiter (atomic, keyed hashes only).
2.1, 2.2, 2.7 done: sign-in flows, registration services, role guards, owner scripts, branded en/bn account emails (D-092, D-093).
2.4, 2.5, 2.6, 2.9, 2.19, 2.21 done: registration, email code, sign-in, forgot password, vendor status screen, draft privacy page, customer/vendor/owner shells, dashboard counts, brand preview behind the owner guard (D-094). Browser tests in `e2e/flows/accounts.spec.ts` read emailed codes from `scripts/e2e-server.ts`.
2.10, 2.15 done: customer profile (details, addresses, email choices, password, other devices, deletion request) and notifications (in-app, email, bell, owner wording and email log) (D-095).
2.11, 2.12, 2.13 done: signed uploads with local and Cloudinary storage, private files, vendor profile and documents, the owner's customer and vendor lists with search, add, edit, block, approve, reject, suspend and "remove personal details" (D-096, D-097).
2.14, 2.18 done: business profile with logo choice and upload, booking settings, setup guide; name and logo reach the panels, sign-in pages and emails (D-098). Gmail, Cloudinary and owner steps are in SETUP.md.
2.8, 2.16 done: optional two-step sign-in with recovery codes, signed-in devices, sign-in history, change log, role table (D-100).
2.17 done: one Content Security Policy for all pages, origin checks by server actions (D-099).
2.20 done: forbidden-field checks on returned data and on every customer, vendor and public page (D-101).
Acceptance done: each rule and the tests that prove it are listed in `docs/phases/phase-2.md`.
Local site: `pnpm db:local` keeps one data folder per port, because a replica set remembers its port.

## Phase 1 (DONE 2026-12-23)
- 1A: planning files created and committed: `docs/ARCHITECTURE.md`, `docs/DATA-MODEL.md`, `docs/DESIGN-SYSTEM.md`, `docs/COVERAGE.md`, `docs/DECISIONS.md`, `docs/PROGRESS.md`, `docs/phases/phase-1.md` … `phase-10.md`, `CLAUDE.md`, `.claude/skills/phase/SKILL.md`.
- Package versions checked against the npm registry; pins recorded in D-002, D-003, D-004.
- 1A approved by the user on 2026-12-22. Q-1…Q-5 unanswered: build the recorded defaults.
- 1B.1 agent skills installed (`.claude/skills/gsap-*`, `threejs-*`, `frontend-design`).
- 1B.2–1B.13 and 1B.20 done: scaffold with exact pins (one mongodb 7.9.1, TypeScript 6.0.3), scripts, ESLint layer rules, env validation, limits, core utilities with tests, DB helpers, system and business modules, Vitest unit + integration projects on a memory replica set (89 tests), seed, coverage checker. Decisions D-076…D-079.
- 1B.14–1B.19 and 1B.21 done: translations (routing, `src/proxy.ts`, message files, key-parity test, formatters), storage interface with local provider and `/api/dev-storage`, email interface (console, SMTP, Resend), `/api/health`, `assets/` tree and README, Dockerfile and ignore files, Playwright (6 projects, console-error and horizontal-scroll checks, 30 smoke tests passing), `docs/SETUP.md`, `.env.example` (tested against the schema), start-up env validation, `pnpm db:local`. Decisions D-080…D-082.
- **Part 1B is complete.**
- 1C.1–1C.4 done: fonts (Anek Bangla `tnum` verified), tokens in `globals.css` with contrast and design-rule tests, three generated logo options with icons and share images (`pnpm brand:build`), `/admin` root layout and `/admin/brand-preview` (404 in production via the proxy). Decisions D-083, D-084.
- 1C.5–1C.6 done: alpona set (rosette, divider, corner, frame, meniscus edge, pour line) from original polar geometry; first illustration set (6 event types) with a plan for the rest (Phase 3 task 3.1b, Phase 4 task 4.5b).
- 1C.7 done: base UI components restyled to DESIGN-SYSTEM §6.1, plus the custom inputs, dialogs, table, stepper, timeline and states; `ui` message namespace in en and bn; new Vitest project `components` (jsdom) with 17 tests (D-085).
- 1C.8 done: PriceDisplay, PriceBreakdown, PriceSummaryBar shell, LanguageSwitch restyle; NumberCounter and useReducedMotion (D-086).
- 1C.9 done: motion helpers (GSAP set-up, Reveal, StaggerGroup, PageTransition, PourLineDraw, splitWords, in-view helpers, lazy ScrollTrigger) with tests; design rule against character splitting (D-087).
- 1C.10 done: component gallery at `/[locale]/dev/components` in both languages.
- 1C.11 done: gallery screenshots at 5 widths in en/bn, axe, touch-target, keyboard, tabular-digit and motion checks; three weakest things fixed (D-088).
- Acceptance done: clean-clone test following SETUP.md (dev and production mode), money/date/ID and transaction tests, phase gate. The clean-clone test found that the share image ignored `APP_URL`; fixed (D-089).

## Phase gate log
| Phase | lint | typecheck | test | build | e2e (360/768/1440, en/bn) | Notes |
|---|---|---|---|---|---|---|
| 1 | pass | pass | pass: 26 files, 203 tests (unit, components, integration) | pass: 18 pages | 57 passed, 21 skipped by design, 0 failed (6 projects) | 2026-12-23. First e2e run failed one touch-target check on hidden Radix form inputs; check corrected, 3/3 then full run green. Docker image not built (Known gaps). |
| 2 | pass | pass | pass: 47 files, 376 tests | pass (built by `scripts/e2e-server.ts`) | 211 tests on one build: 137 passed, 74 skipped by design, 0 failing (7 projects) | 2026-12-25. Run as two servers side by side, 10 tests timed out because the computer was overloaded; both affected files were then rerun whole on the same build with the usual 4 workers: 66 passed. Do not split the browser run on this computer. |
| 4, and 3 without the speed target | pass | pass | pass: 90 files, 930 tests (618 unit and components, 312 integration; one file ran out of its preparation time and passed when repeated) | pass | 511 tests: 343 passed, 164 skipped by design, 3 failed, 1 not run. The three files again in all sizes: 60 passed, 11 skipped; the corrected owner menu test 5 of 5; `last` 1 passed | 2026-12-26. Two failures were steps slower than 5 seconds that did work, the third a wrong new test. The run before (6e7fc45 with Phase 3) found the owner panel fetching every menu page after each save; fixed (D-127). |
| 5 | pass | pass | pass: 101 files, 1,017 tests (657 unit and components, 360 integration) | pass; landing page 189.0 KB (limit 200) | On the branch 248 passed, 40 skipped by design, 0 failing. The other files on main (c476101): 252 tests, 138 passed, 110 skipped by design, 4 failed; the three files again, all sizes: 73 passed, 23 skipped, 0 failing | 2026-12-26. The four failures were steps over the time limit while the computer stood still for about 5 seconds; in the second run 2 of 313 saves took over 2 seconds, both right after the start. Limits are now 10 seconds a step and 60 a test. |
| 3, loading speed | pass | pass | pass: 1,021 tests (661 unit and components, 360 integration) | pass; landing page 187.5 KB (limit 200) | 570 tests in one run: 395 passed, 175 skipped by design, 0 failing | 2026-12-26, on `wave3/speed` (08298ca) with Phase 5 in it. Speed targets met; the method for the largest paint was chosen by the user (D-245). |
| 6 and 7 together | pass | pass | pass: 1,187 tests (734 unit and components, 453 integration) | pass; landing page 187.6 KB (limit 200) | 629 tests in one run (27.8 minutes): 443 passed, 186 skipped by design, 0 failing, with `prices` and `last` | 2026-12-26, on `wave4/phase-6` with Phase 7 joined in; `main` has the same files. New screens looked at in both languages at 360, 768 and 1440, but not every screen in each combination |
| 8 | pass | pass | pass: 1,228 tests (747 unit and components, 481 integration; one outdated list in a security test corrected, that file then passed) | pass; landing page 187.6 KB (limit 200) | 647 tests: 441 passed, 186 skipped by design, 3 failed, 17 not run (41.3 minutes). The three were one test in three sizes that expected the expense download without its new Booking column; corrected, then the whole file in all three sizes 12 of 12, `prices` 16 of 16, `last` 1 of 1 on the same build | 2026-12-26. New screens looked at in both languages at 360, 768 and 1440, but not every screen in each combination |
| 9 | pass | pass | pass: 1,374 tests (807 unit, components, design and texts; 567 integration and security), in three parts side by side | pass; landing page 187.6 KB (limit 200) | 689 tests in five parts one after another (40 minutes): 490 passed, 198 skipped by design, 1 failed. The failure was an outdated test (it did not expect a customer review with its own "Hide" button beside the testimonial, and looked for the old name of "Show on the website"); corrected, then its file and `bookings.spec.ts` 9 of 9 on a build of the final code. `design-idea.spec.ts` with a stand-in for Google: passed in all six sizes | 2026-12-27. The first full run was stopped by the computer for lack of memory; it had found the owner's vendor page crashing when a service was approved while it was open, fixed. After the full run one unused function was removed and tests were corrected, nothing else. New screens looked at in both languages, but not every screen in each combination |

## Known gaps
| Item | Reason | Planned phase |
|---|---|---|
| Cloudinary not tried against a real account | The provider is built; only its names, links and signatures are tested, because there are no keys yet | When the keys are in `.env.local`, before launch (10) |
| Tab icon, share image, page titles, privacy page and manifest ignore a changed name or logo | They are made at build time (D-098); Phase 3 did not connect them | 10 |
| Real emails not tried yet | There is no Gmail app password yet; the sending code is tested without a mail server | When the values are in `.env.local`, before launch (10) |
| Terminal questions of `owner:create` and `owner:reset` not tested | They need a person typing; the services behind them are tested | By hand at first setup (SETUP.md §5) |
| No owner screen for event types; no photo upload for a service category | Left out of Phase 4; both show their seeded names and drawings | 10 |
| Card pictures not tried on Safari or a real phone | Checked in Chromium only; Safari has its own code path (D-179) | 10 |
| Days of neighbouring months in the shared date picker fail the contrast check | Found while building the vendor calendar, which hides them | 10 |
| In Lighthouse's default method the main content appears after 3.2 to 4.7 s | That method counts every script as if it held up the page; without React none of the pages could get under 2.5 s (D-245). Measured on a slowed connection it is 1.1 to 2.2 s | Measure again before launch (10) |
| Links inside signed-in pages are still fetched ahead (up to 0.1 s each) | To be changed for all of them at once, when no other branch is open (D-127) | 10 |
| Notice for an archived service in an event plan is not tested (SRV-07, ERR-09) | Written in Phase 6 without a test of its own | 10 |
| WhatsApp button of a booking not opened in a browser test | It shows only when the owner has entered a number | 10 |
| The server may log "unstable value new Date()" on first opening /build/event or /r/[token] | From the database driver's connections; the page is complete | 10 |
| security/forbidden.spec.ts takes about 3 minutes | It opens every page as every role; its limit is 6 minutes | 10 |
| HEIC photos not tried | No sample file | 10 |
| Ideas from AI not tried with the real Google service | There is no key yet. The request, the checks of the answer and all screens were tried with a stand-in on this computer (`E2E_AI_URL` in `scripts/e2e-server.ts`) | When the key is in `.env.local`, before launch (10) |
| Docker image not built yet | Docker Desktop was not running during Phase 1; the Dockerfile is written | 10 (HOST-03) |

## Measurements
| Date | What | Result |
|---|---|---|
| 2026-12-26 | Lighthouse mobile, landing (Phase 3), median of three runs | /en 92, /bn 86; accessibility and best practices 100; SEO 100 |
| 2026-12-26 | Landing first-load JS / 3D bundle size (Phase 3) | 187.5 KB (limit 200) / 246.9 KB (limit 450) |

Phase 3, 2026-12-26, after the work on speed (commit 08298ca), median of three runs:

| Page | Main content, slowed connection (target 2.5 s) | Main content, default method | Performance, default method |
|---|---|---|---|
| /en | 1.98 s | 3.18 s | 92 |
| /bn | 1.99 s | 3.94 s | 86 |
| /en/services | 1.12 s | 3.23 s | 92 |
| /bn/gallery | 2.17 s | 4.66 s | 81 |
| /en/quote | 1.10 s | 3.33 s | 91 |

The user chose the slowed connection as the method for the 2.5 s target (D-245). Performance 85 is required on the landing page. Every run is in `docs/wave/p3.md`.

The first measurement, 2026-12-25, mobile Lighthouse, one run each, production build on this computer (targets: performance 85, LCP 2.5 s, CLS 0.1):

| Page | Performance | Accessibility | Best practices | LCP | CLS |
|---|---|---|---|---|---|
| /en | 86 | 100 | 100 | 3.7 s | 0 |
| /bn | **80** | 100 | 100 | 4.6 s | 0 |
| /en/services | 93 | 100 | 100 | 3.2 s | 0 |
| /bn/gallery | **76** | 100 | 100 | 5.3 s | 0 |
| /en/quote | 87 | 100 | 100 | 4.0 s | 0 |

First load of the landing page 188.2 KB (limit 200), 3D scene 246.9 KB (limit 450). SEO 66 to 69 only because test copies are closed to search engines.

## Waiting for the user
- Open questions Q-1 to Q-5: answered 2026-12-24 (defaults accepted; the project stays in OneDrive).
- Client confirmation of assumptions A-1 to A-7 (reminded at the end of Phases 4 and 7; remind again after Phase 8).
- Real photos in `assets/`: the user will add them later. Labelled sample artwork is used until then (D-091, Phase 3 task 3.0).
- Logo choice: answered 2026-12-24, option 3 Rim mark (LOGO-06, D-090). Nothing more needed.
- Accounts and keys when needed: MongoDB Atlas (Phase 1B for a shared dev database; local memory server works for tests), Gmail app password or SMTP (Phase 2), Cloudinary (Phase 2), Gemini key (Phase 9, optional), hosting plan before launch (Vercel Pro or another host; Phase 10).

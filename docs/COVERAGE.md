# Coverage

One row per ID and per numbered feature in requirements.md. Each row has a phase. Nothing is unassigned.

- **Status**: `PLANNED` → `IN PROGRESS` → `DONE` (proved in the running app or by a passing test), or `GAP` (named in PROGRESS.md "Known gaps" with a reason).
- **Phase**: the phase that builds it. "3, 5" means started in 3 and finished in 5; the row is `DONE` only after the last phase listed.
- **Where** and **Test** are the planned locations. Update them to the real file, route and test name when the work is done.
- IDs not in the spec were added here for unnumbered items (prefixes such as `HON`, `LP`, `CASE`, `NTF`). Split IDs use a dotted suffix (`ADM-02.a`), so the original ID still matches.
- `pnpm check:coverage` (Phase 1B, D-075) fails if any spec ID is missing from this file or a row has no phase.

---

## §0 Process and honesty

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| PROC-01 | "Phase N" alone is enough to start or resume a phase | 0.1 | 1 | DONE | `CLAUDE.md`, `.claude/skills/phase/SKILL.md` | manual: new session |
| PROC-02 | Context files exist and are kept current | 0.2 | 1 | DONE | `docs/*` (SETUP.md in 1B) | `pnpm check:coverage` |
| PROC-03 | Phase gate before any phase is DONE | 0.3 | every | PLANNED | `docs/phases/phase-N.md` gate section | gate output recorded in PROGRESS.md |
| HON-01 | No fake payment success; no "Delivered" for WhatsApp | 0.4 | 7, 8 | DONE | `modules/payments`, `lib/whatsapp.ts` | `tests/integration/bookings.test.ts`, `tests/integration/accounts.test.ts`, `e2e/flows/payments.spec.ts` |
| HON-02 | No fake AI; manual planner, named as such, when AI is unavailable | 0.4 | 9 | DONE | `src/modules/concepts`, `src/lib/ai` | `tests/integration/design-studio.test.ts`, `e2e/flows/design-studio.spec.ts` |
| HON-03 | No fake/stock photos; no invented reviews, ratings, team, counts, awards | 0.4 | 3 | PLANNED | seed, `siteContent`, landing sections | `e2e/site/no-invented-content.spec.ts` |
| HON-04 | Missing price = "Price on Request" | 0.4 | 4 | DONE | `core/pricing`, `PriceDisplay` | `core/pricing/engine.test.ts`, `core/pricing/properties.test.ts` |
| HON-05 | No dead buttons; unavailable things hidden or labelled | 0.4 | every, 10 | PLANNED | all areas | `e2e/crawl/links.spec.ts` (10) |
| HON-06 | Demo seed data `isDemo`, refused in production, never public in production | 0.4 | 1 | DONE | `lib/db/base-plugin.ts`, `scripts/seed.ts`, `scoped()` | `demo-guard.test.ts`, `scoped.test.ts` (demo hidden in production) |

## §1 Product and access

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| AREA-01 | One repo, one Next.js app, one deployment; four route areas | 1.1 | 1, 2 | DONE | `src/app/[locale]/*`, `src/app/admin` | build, `access.test.ts` |
| ACC-01 | Only `owner` has admin access; owner created by CLI script only | 1.2 | 2 | DONE | `scripts/owner-create.ts`, `core/permissions.ts` | `sign-in.test.ts`, `access.test.ts` |
| ACC-02 | Customers and vendors self-register; vendor sees only "awaiting approval" until approved | 1.2 | 2 | DONE | `/[locale]/register`, `/[locale]/vendor-register`, `/[locale]/vendor` | `registration.test.ts`, `e2e/flows/accounts.spec.ts` |
| ACC-03 | Partners have no login | 1.2 | 2, 8 | DONE | no partner role in `core/permissions.ts`; `partners` collection in Phase 8 | `permissions.test.ts`, `tests/security/forbidden-finance.test.ts` |
| ACC-04 | No other business can register; not a marketplace | 1.2 | 2 | DONE | two registration roles only (`modules/users/service.ts`) | `registration.test.ts`, `permissions.test.ts` |
| ACC-05 | Admin login unlinked and excluded from search engines | 1.2 | 2 | IN PROGRESS | `/admin/sign-in`, `noindex` meta; `robots.ts` in Phase 3 (3.12) | `e2e/security/headers.spec.ts` |
| PD-01 | Host: Vercel first, code host-neutral | 1.3 | 1, 10 | IN PROGRESS | `next.config.ts`, `Dockerfile` | docker build (10) |
| PD-02 | Sign-in: email OTP + password; phone collected, unverified | 1.3 | 2 | DONE | `lib/auth/flows.ts` (D-092) | `sign-in.test.ts`, `registration.test.ts` |
| PD-03 | AI only in Event Design Studio, text only, manual fallback | 1.3 | 9 | DONE | `src/lib/ai`, used only by `src/modules/concepts/assist.ts` | `tests/integration/design-studio.test.ts` |
| PD-04 | Full EN/BN on site, customer, vendor; admin English only | 1.3 | 1, every | IN PROGRESS | `messages/`, `lib/i18n` | `tests/i18n/keys.test.ts` |
| PD-05 | Brand palette from client document; generated logo | 1.3 | 1 | DONE | `globals.css`, `components/brand` | `contrast.test.ts` |
| PD-06 | Real event photos from `/assets` | 1.3 | 1, 3 | IN PROGRESS | `assets/`, `scripts/import-assets.ts` | `import-assets.test.ts` |
| PD-07 | Free services wherever possible | 1.3 | 1 | DONE | `docs/SETUP.md` | review |

## §2 Improvements

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| IMP-01 | Package pricing by difference from the engine | 2 | 4, 5 | DONE | `core/pricing/package.ts`, `PackageCustomiser` | `src/core/pricing/packages.test.ts`, `tests/integration/packages.test.ts`, `e2e/prices/prices.spec.ts` |
| IMP-02 | One rate table: catering type × item slab × guest slab | 2 | 4 | DONE | `cateringConfigVersions`, `core/pricing/catering.ts` | `core/pricing/engine.test.ts`, `tests/integration/pricing-config.test.ts` |
| IMP-03 | Menus made of slots; a slot counts once | 2 | 4 | DONE | `core/pricing/items.ts`, `menuTemplates` | `core/pricing/engine.test.ts`, `tests/integration/pricing-config.test.ts` |
| IMP-04 | `countsTowardSlab` switch per dish | 2 | 4 | DONE | `menuItems` | `core/pricing/engine.test.ts`, `tests/integration/pricing-config.test.ts` |
| IMP-05 | Exact accounting definitions without double counting | 2 | 8 | DONE | `src/core/finance` | `src/core/finance/*.test.ts`, `tests/integration/accounts.test.ts` |
| IMP-06 | Commission with direction payable/receivable | 2 | 8 | DONE | `src/modules/commissions`, `src/core/finance/commissions.ts` | `src/core/finance/commissions.test.ts`, `tests/integration/accounts.test.ts` |
| IMP-07 | Change orders: new revision, new snapshot, old untouched | 2 | 7 | DONE | `changeRequests`, `bookingSnapshots` | `tests/integration/quotations.test.ts`, `tests/integration/quotation-packages.test.ts`, `e2e/flows/bookings.spec.ts` |
| IMP-08 | UPI QR + "I have paid" (ref + screenshot), awaiting verification | 2 | 8 | DONE | `src/modules/payments/components/{upi-panel,paid-form}.tsx` | `e2e/flows/payments.spec.ts` |
| IMP-09 | Comparison shows owner-set public price, never vendor rate | 2 | 7, 9 | DONE | vendor DTOs, `/compare` | `tests/integration/bookings.test.ts`, `tests/integration/compare-vendors.test.ts`, `e2e/flows/compare.spec.ts` |
| IMP-10 | Polling instead of WebSockets | 2 | 2, 9 | DONE | `/api/poll/notifications`, `/api/poll/tracker` | `tests/security/access.test.ts`, `tests/integration/tracker.test.ts` |
| IMP-11 | Print-ready HTML + browser-rendered images for Bengali | 2 | 7, 9 | DONE | `/print/*`, `src/modules/designs/components/picture.ts` | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts`, `e2e/flows/designs.spec.ts` |
| IMP-12 | Blocked dates and max events/day; customer "Check availability", owner warning | 2 | 6, 7 | DONE | `calendarBlocks`, `settings`, availability service | `src/core/availability.test.ts`, `tests/integration/event-plans.test.ts` (closed day, day too near) |
| IMP-13 | Optional authenticator 2FA for owner with recovery codes | 2 | 2 | DONE | `lib/auth/flows.ts`, `/admin/security` (D-100) | `owner-security.test.ts`, `e2e/last/owner-security.spec.ts` |
| IMP-14 | Gallery "customer agreed to publish" flag required | 2 | 3 | PLANNED | `galleryItems.consent` | `gallery.test.ts` |
| IMP-15 | Version checks on edits; idempotency keys on submissions and payments | 2 | 1, 6, 8 | IN PROGRESS | `lib/db/versioned.ts`, `modules/system/service.ts` (`runIdempotent`) | `scoped.test.ts`, `system.test.ts` |

## §3 Technology

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| TECH-01 | Next.js 16.5.x App Router, React 19; no separate backend | 3.1 | 1 | DONE | `package.json` | build |
| TECH-02 | TypeScript 6.0.x strict (never 7) | 3.1 | 1 | DONE | `package.json` (6.0.3, D-002), `tsconfig.json` | `pnpm typecheck` |
| TECH-03 | Tailwind CSS 4 + shadcn/ui, fully restyled for public/customer/vendor | 3.1 | 1 | DONE | `globals.css`, `components/ui` | visual review |
| TECH-04 | MongoDB Atlas Free + Mongoose 9 | 3.1 | 1 | DONE | `lib/db` | integration tests |
| TECH-05 | `mongodb` driver 7.x, single copy in lockfile | 3.1 | 1 | DONE | `package.json` overrides (7.9.1, D-003) | `pnpm why mongodb` in gate |
| TECH-06 | Better Auth 1.7.x + mongo adapter + emailOTP + twoFactor | 3.1 | 2 | DONE | `lib/auth/server.ts` | `sign-in.test.ts`, `owner-security.test.ts` |
| TECH-07 | Redux Toolkit only for complex builders | 3.1 | 5 | DONE | `src/store/*` | `src/store/draft-sync.test.tsx` |
| TECH-08 | React Hook Form + Zod 4; same schema client and server | 3.1 | 1, 2 | DONE | `modules/*/schema.ts`, `useActionForm` | `schema.test.ts`, `use-action-form.test.tsx` |
| TECH-09 | next-intl 4 | 3.1 | 1 | DONE | `lib/i18n`, `proxy.ts` | `tests/i18n/keys.test.ts` |
| TECH-10 | GSAP 3 + @gsap/react; Lenis on public pages only | 3.1 | 1, 3 | IN PROGRESS | `components/motion` | `check-bundles.mjs` |
| TECH-11 | Three.js + R3F + drei: landing (and at most one other public moment) | 3.1 | 3 | PLANNED | `components/three` (D-047) | `check-bundles.mjs` |
| TECH-12 | Recharts for admin and dashboards | 3.1 | 8 | DONE | `src/components/admin/charts.tsx` (HTML and CSS instead of Recharts, D-277) | `src/core/chart.test.ts`, `e2e/flows/payments.spec.ts` |
| TECH-13 | Cloudinary free plan behind a storage interface | 3.1 | 1, 2 | DONE | `lib/storage` (local and Cloudinary; not yet tried with a real account) | `storage.test.ts`, `cloudinary.test.ts` |
| TECH-14 | Nodemailer SMTP default; Resend option | 3.1 | 1, 2 | DONE | `lib/email` (not yet tried with a real account) | `email.test.ts` |
| TECH-15 | `@google/genai`, model name from env | 3.1 | 9 | DONE | `src/lib/ai/gemini.ts`, `GEMINI_MODEL` | `src/lib/env.test.ts`; not tried with a real key |
| TECH-16 | Vitest, mongodb-memory-server replica set, Playwright | 3.1 | 1 | DONE | `vitest.config.mts`, `tests/setup`, `playwright.config.ts`, `scripts/e2e-server.ts` | `transaction.test.ts` |
| TECH-17 | pnpm | 3.1 | 1 | DONE | `packageManager` field | — |
| TECH-18 | Install and commit GSAP, Three.js and frontend-design agent skills | 3.2 | 1 | DONE | `.claude/skills/*` | files present |
| LIM-01 | Atlas limits: no files in DB, indexed list queries, pagination, lean reads | 3.3 | 1, every | IN PROGRESS | `lib/db`, `config/limits.ts` | index review (10) |
| LIM-02 | One daily cron; everything else computed on read | 3.3 | 7 | DONE | `/api/cron/daily` | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| LIM-03 | Browser uploads go directly to Cloudinary (signed) | 3.3 | 2 | DONE | signed by a server action, sent straight from the browser (D-096) | `uploads.test.ts`, `cloudinary.test.ts` |
| LIM-04 | Email only for important events | 3.3 | 2 | DONE | `core/notifications.ts` (email defaults per type) | `notifications.test.ts` |
| LIM-05 | Never send names, phones, emails, addresses to Gemini | 3.3 | 9 | DONE | `src/core/concepts.ts` (`withoutPersonalDetails`) | `src/core/concepts.test.ts`, `tests/integration/design-studio.test.ts` |
| LIM-06 | Limits kept in configuration, not scattered | 3.3 | 1 | DONE | `src/config/limits.ts` | review |
| HOST-01 | No Vercel-only products | 3.4 | 1, 10 | IN PROGRESS | dependencies | `check-production.ts` |
| HOST-02 | Node.js runtime; no runtime writes to local disk | 3.4 | 1 | DONE | route configs, storage (D-062) | review |
| HOST-03 | `output: "standalone"` + working Dockerfile | 3.4 | 1, 10 | IN PROGRESS | `next.config.ts`, `Dockerfile` | docker build and run (10); Docker Desktop was not running in Phase 1, so the image is not built yet |
| HOST-04 | Cron at `POST /api/cron/daily` with `CRON_SECRET`; `vercel.json` one caller; alternatives in SETUP | 3.4 | 7 | DONE | `/api/cron/daily`, `vercel.json`, `docs/SETUP.md` | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| HOST-05 | All settings from env, Zod-validated at startup, readable errors | 3.4 | 1 | DONE | `src/lib/env.ts` | `env.test.ts` |
| HOST-06 | SETUP says Hobby is non-commercial; ≥2 checked alternatives | 3.4 | 1, 10 | IN PROGRESS | `docs/SETUP.md` | review |
| ENV-01 | `.env.example` with all listed variables, each commented | 3.5 | 1 | DONE | `.env.example` | `env.test.ts` (keys match schema) |
| ENV-02 | Dev runs with only `MONGODB_URI` + two auth values | 3.5 | 1 | DONE | `lib/env.ts` defaults | `env.test.ts` |
| ENV-03 | `console` email and `local` storage refused in production | 3.5 | 1 | DONE | `lib/env.ts` (D-008) | `env.test.ts` |

## §4 Architecture

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| ARCH-01 | Folder structure with layer boundaries | 4.1 | 1 | DONE | `docs/ARCHITECTURE.md` §2 | ESLint zones |
| ARCH-02 | `core/` has no DB, network or React imports; tested directly | 4.2 | 1 | DONE | `eslint.config.mjs` | lint |
| ARCH-03 | Only `modules/*/service.ts` writes to the DB | 4.2 | 1, every | IN PROGRESS | ESLint rule | lint |
| ARCH-04 | Actions/handlers: session + role, Zod, service, DTO | 4.2 | 2, every | IN PROGRESS | `actions.ts` pattern | `access.test.ts`, `owner-security.test.ts`, `business.test.ts` |
| ARCH-05 | Every response through a DTO; separate customer and vendor DTO types | 4.2 | 2, every | IN PROGRESS | `modules/*/queries.ts` return plain objects made field by field | `forbidden-fields.test.ts` |
| ARCH-06 | Multi-collection changes in MongoDB transactions | 4.2 | 1 | DONE | `lib/db/transaction.ts` | `transaction.test.ts` |
| ARCH-07 | Store UTC, show Asia/Kolkata; event date = calendar date + local times | 4.2 | 1 | DONE | `core/dates.ts` (D-015) | `dates.test.ts` |
| MON-01 | Integer paise everywhere | 4.3 | 1 | DONE | `core/money.ts` (D-014) | `money.test.ts` |
| MON-02 | Round each line to paisa; final total to rupee; rounding line if non-zero | 4.3 | 1, 4 | DONE | `core/money.ts`, engine (D-036) | `core/pricing/engine.test.ts`, `tests/integration/pricing-config.test.ts` |
| MON-03 | Indian grouping `₹1,14,000`; Western digits in both languages | 4.3 | 1 | DONE | `core/money.ts`, `lib/i18n/format.ts` | `money.test.ts`, `format.test.ts` |
| ID-01 | Readable numbers: ENQ, BK, QT (+R revision), RC, EX, VP, TS | 4.4 | 1 | DONE | `core/ids.ts` | `ids.test.ts` |
| ID-02 | Atomic counters; numbers never reused; URLs use DB IDs or tokens | 4.4 | 1 | DONE | `counters`, `modules/system` | `counters.test.ts` |
| FUT-01 | `businessId` on every record; seed creates one business | 4.5 | 1 | DONE | `base-plugin`, `scripts/seed.ts` | `scoped.test.ts` |
| FUT-02 | All queries via a `businessId` helper; unique indexes include it | 4.5 | 1 | DONE | `lib/db/scoped.ts` | `scoped.test.ts` |
| FUT-03 | No interface for multiple businesses, subscriptions or platform commission | 4.5 | every | PLANNED | (absence) | review (10) |
| FUT-04 | One page in ARCHITECTURE on how each future item would be added | 4.5 | 1 | DONE | `docs/ARCHITECTURE.md` §13 | review |

## §5 Design

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| DES-01 | Direction: crafted drink + Bengali celebration; pour and alpona motifs | 5.1 | 1, 3 | IN PROGRESS | `docs/DESIGN-SYSTEM.md`, brand components | screenshot review |
| DES-02 | Avoid list: purple gradients, glass cards, identical 3-col icon grids, centred everything, emoji icons, invented counters | 5.1 | 1, 3 | IN PROGRESS | design review checklist | screenshot review |
| LOGO-01 | Original SVG mark joining SD with a glass or pour shape | 5.2 | 1 | DONE | `components/brand/logo/*` | `/admin/brand-preview` |
| LOGO-02 | Wordmark in English and Bengali | 5.2 | 1 | DONE | `components/brand/logo/*` | preview |
| LOGO-03 | Full lockup, mark only, one-colour version | 5.2 | 1 | DONE | `public/brand/*` | preview |
| LOGO-04 | Favicon set, app icon, social share image | 5.2 | 1 | DONE | `src/app/icon*`, `opengraph-image` | file check |
| LOGO-05 | Three options on `/admin/brand-preview` (dev only until sign-in, then owner only) | 5.2 | 1, 2 | DONE | `/admin/brand-preview` (owner only) | `e2e/visual/brand.spec.ts` |
| LOGO-06 | Option 1 by default; user chooses | 5.2 | 1 | DONE | `config/brand.ts`, `businesses.logo.option` (option 3 chosen, D-090) | `logo-default.test.ts` |
| LOGO-07 | Owner can replace the logo in Business Profile | 5.2 | 2 | DONE | `/admin/business-profile` (D-098) | `business.test.ts`, `e2e/flows/owner-business.spec.ts` |
| COL-01 | Colour tokens from the client document | 5.3 | 1 | DONE | `globals.css` `@theme` | `contrast.test.ts` |
| COL-02 | `gold` never used for text or meaningful icons on light | 5.3 | 1, every | IN PROGRESS | lint check, components | `contrast.test.ts` |
| COL-03 | Success, warning, danger, info pass 4.5:1 | 5.3 | 1 | DONE | tokens (DESIGN-SYSTEM §2.2) | `contrast.test.ts` |
| TYPE-01 | Tiro Bangla display; Anek Bangla interface and body | 5.4 | 1 | DONE | `lib/fonts.ts` | visual |
| TYPE-02 | Self-host via `next/font`; subset by script; preload first screen only | 5.4 | 1 | DONE | `lib/fonts.ts` | Lighthouse (3) |
| TYPE-03 | Bengali line height ~1.7 body / 1.35 headings; no negative letter spacing | 5.4 | 1 | DONE | `globals.css` `:lang(bn)` | visual |
| TYPE-04 | No character-level animation on Bengali (word/line only) | 5.4 | 1, 3 | IN PROGRESS | `components/motion/split-words.tsx` | `motion.test.tsx`, `rules.test.ts` |
| TYPE-05 | Tabular figures for prices (companion font if needed) | 5.4 | 1 | DONE | `PriceDisplay` | visual |
| TYPE-06 | Bengali up to 40% longer: no fixed-width buttons or truncation of important text | 5.4 | 1, every | IN PROGRESS | components | e2e at 320 px in `bn` |
| LP-01 | Hero: turning 3D stage with mandap and 12 service objects, two buttons, camera flies down (D-319) | 5.5 | 3 | DONE | `StageStory`, `three/stage/grand-stage.ts` | `e2e/site/pages.spec.ts`, `e2e/site/hero.spec.ts` |
| LP-02 | What we do: 12 categories as 3D objects that turn to the front while scrolling | 5.5 | 3 | DONE | `StageStory` | `e2e/site/pages.spec.ts`, `e2e/smoke/home.spec.ts`, `e2e/site/hero.spec.ts` |
| LP-03 | Popular services | 5.5 | 3, 4 | DONE | landing section (hidden if none) | `e2e/site/pages.spec.ts`; hidden until the owner marks popular services |
| LP-04 | Build your plate: interactive thali; live count and slab via engine; POR; carries over to Menu Builder | 5.5 | 3, 5 | DONE | `ThaliBuilder`, `ThaliView` | `src/modules/menus/plate-price.test.ts`, `e2e/prices/prices.spec.ts` |
| LP-05 | Featured packages | 5.5 | 5 | DONE | landing section (hidden if none) | `e2e/prices/prices.spec.ts`, `src/modules/packages/filter.test.ts` |
| LP-06 | Celebrations: pinned horizontal journey (desktop), vertical list (mobile), real photos | 5.5 | 3 | DONE | `DaysStreet` | `e2e/site/pages.spec.ts`, `e2e/site/hero.spec.ts` |
| LP-07 | Recent event gallery with expand-to-lightbox | 5.5 | 3 | DONE | `GalleryMosaic`, `Lightbox` | `e2e/site/pages.spec.ts`, `e2e/smoke/home.spec.ts` |
| LP-08 | Why choose us: owner-editable statements, no numbers | 5.5 | 3 | DONE | `siteContent home.whyChooseUs` | `e2e/site/pages.spec.ts`, `e2e/smoke/home.spec.ts` |
| LP-09 | Booking process line drawing through Plan, Customise, Quotation, Advance, Celebrate | 5.5 | 3 | DONE | `BookingSteps` | `e2e/site/pages.spec.ts`, `e2e/site/hero.spec.ts` |
| LP-10 | Reviews and testimonials: approved only | 5.5 | 3, 9 | DONE | landing section | `e2e/site/pages.spec.ts`, `e2e/site/owner-website.spec.ts`, `tests/integration/reviews.test.ts` |
| LP-11 | Final call to action: quote, contact, WhatsApp | 5.5 | 3 | DONE | landing section | `e2e/site/pages.spec.ts`, `e2e/smoke/home.spec.ts` |
| LP-12 | Footer: address, map link, service areas, social, policies | 5.5 | 3 | DONE | `SiteFooter` | `e2e/site/pages.spec.ts`, `e2e/smoke/home.spec.ts` |
| LP-13 | Always visible: header with language switch and sign-in menu, WhatsApp button, "Get a Quote" | 5.5 | 3 | DONE | `SiteHeader`, `WhatsAppButton` | `e2e/site/pages.spec.ts`, `e2e/smoke/home.spec.ts` |
| MOT-01 | Page transitions: short fade and rise, ≤250 ms delay | 5.6 | 1, 3 | IN PROGRESS | `PageTransition` | `motion.test.tsx` |
| MOT-02 | Card entrance staggered on first view only | 5.6 | 1, 3 | IN PROGRESS | `StaggerGroup`, `rise` (D-328) | visual |
| MOT-03 | Hover/button 120–200 ms, transform and opacity only | 5.6 | 1 | DONE | tokens | visual |
| MOT-04 | Modal, drawer, expand/collapse 200–300 ms, interruptible | 5.6 | 1 | DONE | `Dialog`, `Drawer` | visual |
| MOT-05 | Progress animation: wizard steps, booking timeline | 5.6 | 1, 6, 7 | DONE | `Stepper`, `Timeline` | `e2e/flows/event.spec.ts`, `e2e/flows/bookings.spec.ts` |
| MOT-06 | Number counter: prices and dashboard totals animate old → new | 5.6 | 1 | DONE | `NumberCounter` | `ui/price/price.test.tsx` |
| MOT-07 | Skeletons match final layout | 5.6 | 1, every | IN PROGRESS | `Skeleton` per page | CLS check |
| MOT-08 | Motion intensity by area (public expressive; customer calm; vendor/admin minimal) | 5.6 | 1, every | IN PROGRESS | DESIGN-SYSTEM §1.5 | review |
| MOT-09 | `prefers-reduced-motion`: no scroll effects, no 3D motion, instant transitions | 5.6 | 1, 3 | IN PROGRESS | `useReducedMotion` | `e2e/a11y/reduced-motion.spec.ts` |
| MOT-10 | `useGSAP` with cleanup; refresh ScrollTrigger after fonts and images | 5.6 | 1, 3 | IN PROGRESS | `components/motion` | review |
| MOT-11 | 3D after main paint, capability-gated, still image fallback (data-saver, reduced motion, no WebGL) | 5.6 | 3 | DONE | `landing/use-stage.ts` | `e2e/site/hero.spec.ts` |
| MOT-12 | Pause 3D off-screen or when hidden; pixel ratio ≤1.75 | 5.6 | 3 | PLANNED | `three/stage/view.ts` | unit + manual |
| MOT-13 | All content readable and buttons working without JS animation | 5.6 | 3 | PLANNED | progressive enhancement | `e2e/site/no-js.spec.ts` |
| PERF-01 | Mobile Lighthouse landing: Perf 85+, A11y 95+, SEO 95+, BP 95+ | 5.7 | 3, 10 | IN PROGRESS | — | Lighthouse 2026-12-26, median of three: /en 92, /bn 86; accessibility and best practices 100; SEO 100 on an open copy; again before launch (10) |
| PERF-02 | LCP < 2.5 s, CLS < 0.1 on simulated 4G; LCP element text or image | 5.7 | 3 | DONE | — | Lighthouse 2026-12-26 on a really slowed connection (D-245): 1.1 to 2.2 s on five pages, CLS at most 0.001 |
| PERF-03 | Landing first-load JS < 200 KB compressed (excl. lazy 3D) | 5.7 | 3 | DONE | — | `scripts/check-bundles.mjs` |
| PERF-04 | 3D bundle + model < 450 KB compressed | 5.7 | 3 | DONE | — | `scripts/check-bundles.mjs` |
| PERF-05 | Three.js absent from customer, vendor and admin bundles | 5.7 | 3, 10 | DONE | — | `scripts/check-bundles.mjs` |
| A11Y-01 | WCAG 2.2 AA keyboard access | 5.7 | 1, every | IN PROGRESS | components | axe + keyboard e2e |
| A11Y-02 | Visible focus | 5.7 | 1 | DONE | tokens | axe |
| A11Y-03 | Labels on all controls | 5.7 | 1 | DONE | form kit | axe |
| A11Y-04 | Live-region announcements for price changes | 5.7 | 4, 5 | DONE | `PriceBreakdown` | `e2e/prices/prices.spec.ts`, `e2e/flows/builder.spec.ts` |
| A11Y-05 | Touch targets ≥ 44 px | 5.7 | 1 | DONE | tokens | e2e size check |
| RESP-01 | Works at 320, 360, 375, 390, 430, 768, 1024, 1440 px | 5.8 | every | IN PROGRESS | Public, builder and customer pages done, also sideways phones and upright tablets (D-326); owner and vendor panels at 360, 768, 1440 | `e2e/site/shapes.spec.ts`, every screen test |
| RESP-02 | Panels: bottom nav ≤5 items + "More" sheet on mobile | 5.8 | 2 | DONE | `components/panel/panel-shell.tsx` (bottom bar; the "More" sheet comes when a panel has more than five sections, Phase 6) | `event.spec.ts`, `designs.spec.ts` (through "More" on small screens) |
| RESP-03 | Tables become cards on mobile | 5.8 | 1 | DONE | `ResponsiveTable` | e2e |
| RESP-04 | Price summary: sticky bottom bar expanding to full breakdown | 5.8 | 1, 5 | DONE | `PriceSummaryBar` | `e2e/prices/prices.spec.ts`, `e2e/flows/builder.spec.ts` |
| RESP-05 | Long forms split into steps on mobile | 5.8 | 2, 6 | DONE | `Stepper` is ready; Phase 2 forms are short, the event builder uses it in Phase 6 | `event.spec.ts`, `designs.spec.ts` (through "More" on small screens) |

## §6 Assets

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| AST-01 | `assets/` folder tree with simple-language README | 6 | 1 | DONE | `assets/README.md` | file check |
| AST-02 | Optional `info.json` per event subfolder (title EN/BN, date, guests, services, theme, budget range, consent) | 6 | 3 | DONE | `scripts/import-assets.ts` | `tests/integration/import-assets.test.ts` |
| AST-03 | `pnpm assets:import`: category from folder name, fix rotation | 6 | 3 | DONE | `scripts/import-assets.ts` | `tests/integration/import-assets.test.ts` |
| AST-04 | Remove GPS and personal metadata | 6 | 3 | DONE | sharp pipeline | `tests/integration/import-assets.test.ts` |
| AST-05 | Optimised AVIF and WebP sizes + blur placeholder, uploaded via storage interface | 6 | 3 | DONE | sharp + `lib/storage` | `tests/integration/import-assets.test.ts` |
| AST-06 | Gallery item per file, unpublished, linked to category | 6 | 3 | DONE | `galleryItems` | `tests/integration/import-assets.test.ts` |
| AST-07 | Skip already-imported files by content hash; report added/skipped/failed | 6 | 3 | DONE | `contentHash` | `tests/integration/import-assets.test.ts` |
| AST-08 | Handle HEIC or list files that need converting | 6 | 3 | IN PROGRESS | D-064 | `tests/integration/import-assets.test.ts`; not tried with a real HEIC photo |
| AST-09 | Raw files git-ignored and excluded from deployment; README says keep a backup | 6 | 1 | DONE | `.gitignore`, `.dockerignore`, `.vercelignore` | file check |
| AST-10 | No stock photos; branded illustration and ornament; dish category icons | 6 | 1, 3, 4 | DONE | `components/brand/illustrations` | `components/brand/illustrations/dishes.ts` |
| AST-11 | Owner reviews, tags and publishes imports in admin gallery, incl. bulk | 6 | 3 | DONE | `/admin/gallery` | `e2e/site/owner-website.spec.ts` |

## §7 Public website

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| PUB-00 | Public pages owner-editable, server-rendered, cached, refreshed on owner change | 7 | 3 | DONE | `"use cache"` + tags (D-060) | `src/lib/site-cache.test.ts`, `e2e/site/owner-website.spec.ts` |
| PUB-01 | Home | 7 | 3 | DONE | `/[locale]` | `e2e/site/pages.spec.ts` |
| PUB-02 | About Us: story, values, Our Team | 7 | 3 | DONE | `/[locale]/about`, `PageStage` | `e2e/site/pages.spec.ts` |
| PUB-03 | Services: 12 categories, filter and search | 7 | 3 | DONE | `/[locale]/services`, `ServiceParade` | `e2e/site/pages.spec.ts`, `e2e/site/hero.spec.ts` |
| PUB-04 | Service detail: name, description, gallery, details, packages, pricing or POR, availability, locations, options, enquiry and booking buttons | 7 | 3, 4, 5 | IN PROGRESS | `/[locale]/services/[category]/[service]` | `e2e/site/pages.spec.ts`; booking a single service comes with Phase 6 |
| PUB-05 | Catering: four types compared, sample menu, links to Menu Builder and Catering Base Package | 7 | 3, 5 | DONE | `/[locale]/catering`, `PageStage` | `e2e/site/pages.spec.ts`, `e2e/site/hero.spec.ts` |
| PUB-06 | Packages: filters; detail with inclusions, exclusions, menu, add-ons, terms, "Customise" | 7 | 5 | DONE | `/[locale]/packages` | `e2e/prices/prices.spec.ts`, `src/modules/packages/filter.test.ts` |
| PUB-07 | Build Your Own Event without an account; sign-in only to save, share, submit; draft survives sign-up | 7 | 6 | DONE | `/[locale]/build/event` | `event.spec.ts` (guest plans, registers, sends) |
| PUB-08 | Gallery: real photos/videos; filter by event type, decoration, catering, photography, theme, budget | 7 | 3 | DONE | `/[locale]/gallery` | `e2e/site/pages.spec.ts` |
| PUB-09 | Themes & Inspiration: six collections | 7 | 3 | DONE | `/[locale]/themes`, `PageStage` | `e2e/site/pages.spec.ts`, `e2e/site/hero.spec.ts` |
| PUB-10 | Reviews: approved reviews with service ratings | 7 | 3, 9 | DONE | `/[locale]/reviews` | `e2e/site/pages.spec.ts`, `tests/integration/website.test.ts`, `tests/integration/reviews.test.ts` |
| PUB-11 | Contact: form, phone, email, address, map, hours, WhatsApp | 7 | 3 | DONE | `/[locale]/contact` | `e2e/site/forms.spec.ts`, `tests/integration/website.test.ts` |
| PUB-12 | Our Team, Service Areas, FAQ; hidden from navigation when empty | 7 | 3 | DONE | `/[locale]/team` etc. | `e2e/site/pages.spec.ts`, `e2e/site/owner-website.spec.ts` |
| PUB-13 | Terms, Privacy, Cancellation & Refund drafts marked "Draft: owner must review"; owner to-do; no invented legal facts | 7 | 3 | DONE | `/[locale]/terms` etc., setup guide | `e2e/site/pages.spec.ts` |
| PUB-14 | Quick quote form creates a real enquiry | 7 | 3 | DONE | `/[locale]/quote`, `QuickQuoteDialog` (D-073) | `e2e/site/forms.spec.ts`, `tests/integration/website.test.ts` |
| PUB-15 | WhatsApp `wa.me` link with prefilled message in current language | 7 | 3 | DONE | `lib/whatsapp.ts` | `e2e/site/pages.spec.ts` |
| PUB-16 | Map: static card that loads Google Maps embed on tap; no paid key | 7 | 3 | DONE | `MapCard` | `e2e/site/pages.spec.ts` |
| PUB-17 | Social links from Business Profile | 7 | 3 | DONE | `SiteFooter` | `e2e/site/pages.spec.ts` |
| PUB-18 | Navigation: Home, About, Services, Catering, Packages, Build Your Own Event, Gallery, Reviews, Contact, Customer Login, Vendor Login | 7 | 3, 6 | IN PROGRESS | `SiteHeader` (unbuilt items hidden until their phase) | `e2e/site/pages.spec.ts`; Packages and Build Your Own Event are not in the top menu yet, Reviews comes with Phase 9 |
| PUB-19 | SEO: metadata per page and language, hreflang, sitemap, robots, LocalBusiness + FAQ structured data, share images | 7 | 3 | DONE | `generateMetadata`, `sitemap.ts`, `robots.ts` | `e2e/site/seo.spec.ts` |
| PUB-20 | Spam protection: honeypot, timing check, rate limit on public forms | 7 | 3 | DONE | `lib/spam.ts`, `lib/rate-limit.ts` | `e2e/site/forms.spec.ts`, `tests/integration/website.test.ts` |
| PUB-21 | Language in address; switcher keeps page; default EN; first-visit "বাংলায় দেখুন" prompt; cookie and account | 7 | 1, 2, 3 | DONE | `proxy.ts`, `LanguageSwitch`, `BengaliPrompt`, `users.locale` | `e2e/smoke/home.spec.ts` |

## §8 Catalogue

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| SRV-01 | Seed 12 categories; owner adds, edits, reorders, activates, archives categories and subcategories | 8.1 | 3 | DONE | `serviceCategories`, `/admin/service-categories` | `tests/integration/catalog-admin.test.ts`, `tests/integration/catalog-public.test.ts` |
| SRV-02 | Service fields: bilingual name/description, images, details, included items, options, locations, availability, status, featured, popular, linked packages | 8.1 | 3, 4 | IN PROGRESS | `services`, `/admin/services/[id]` | `tests/integration/catalog-admin.test.ts`, `tests/integration/catalog-public.test.ts` |
| SRV-03 | Seed wizard add-ons: stage, entrance, mandap, return gifts, invitation cards, extra counters, special arrangements | 8.1 | 4 | DONE | seed | `tests/integration/catalog-public.test.ts`, `core/pricing/rules.test.ts`, `tests/integration/pricing-config.test.ts` |
| SRV-04 | Several pricing rules per service: 11 types | 8.1 | 4 | DONE | `servicePricingRules`, `core/pricing/rules.ts` | `tests/integration/catalog-public.test.ts`, `core/pricing/rules.test.ts`, `tests/integration/pricing-config.test.ts` |
| SRV-05 | Selling price, internal cost, additional charges, vendor rate set separately; only selling + additional reach customers | 8.1 | 4 | DONE | rule model + DTOs | `tests/security/forbidden-pricing.test.ts`, `tests/integration/pricing-config.test.ts`, `tests/integration/catalog-admin.test.ts` |
| SRV-06 | Min/max quantity, minimum charge, start/end dates | 8.1 | 4 | DONE | rule model, engine | `tests/integration/catalog-public.test.ts`, `core/pricing/rules.test.ts`, `tests/integration/pricing-config.test.ts` |
| SRV-07 | Archived service stays in old bookings; drafts show notice and alternative | 8.1 | 4, 6 | IN PROGRESS | services + builder notices | `tests/integration/catalog-admin.test.ts`, `tests/integration/catalog-public.test.ts`; the notice in the event builder is written, a test of it is missing |
| FOOD-01 | Dish fields (BN/EN names, image, category, veg, premium, prices, surcharge, description, availability, alternatives, countsTowardSlab, active) | 8.2 | 4 | DONE | `menuItems` | `tests/integration/catalog-admin.test.ts` |
| FOOD-02 | 17 food categories | 8.2 | 4 | DONE | `menuCategories` seed | `tests/integration/catalog-admin.test.ts` |
| FOOD-03 | Quick add, bulk edit, CSV import and export | 8.2 | 4 | DONE | `/admin/catering/dishes` | `tests/integration/catalog-admin.test.ts` |
| FOOD-04 | Price-field meanings as admin help text (normal, premium, live counter) | 8.2 | 4 | DONE | dish form `HelpTip` | `tests/integration/catalog-admin.test.ts` |
| FOOD-05 | Customers never change dish prices; server ignores browser prices | 8.2 | 4 | DONE | actions ignore price fields | `tests/security/forbidden-pricing.test.ts`, `tests/integration/pricing-config.test.ts`, `tests/integration/catalog-admin.test.ts` |
| MENU-01 | Menu = ordered sections of slots; single, choose-one, alternatives | 8.3 | 4 | DONE | `menuTemplates` | `tests/integration/catalog-admin.test.ts`, `e2e/flows/owner-pricing.spec.ts` |
| MENU-02 | Slot counts once; alternatives use highest surcharge | 8.3 | 4 | DONE | `core/pricing/items.ts` (D-030) | `core/pricing/engine.test.ts`, `tests/integration/pricing-config.test.ts` |
| MENU-03 | Owner creates, edits, duplicates, archives, features templates | 8.3 | 4 | DONE | `/admin/menus` | `tests/integration/catalog-admin.test.ts`, `e2e/flows/owner-pricing.spec.ts` |
| MENU-04 | Seed "Bengali Wedding Catering, 800 guests": 19 slots, Bengali names, no prices | 8.3 | 4 | DONE | seed | `tests/integration/catalog-admin.test.ts`, `e2e/flows/owner-pricing.spec.ts` |
| MB-01 | Search in Bengali, English, Latin spellings; per-dish keywords | 8.4 | 5 | DONE | dish browser (D-070) | `src/modules/food/search.test.ts`, `e2e/flows/builder.spec.ts` |
| MB-02 | Filters: category, veg/non-veg, premium, live counters | 8.4 | 5 | DONE | dish browser | `src/modules/food/search.test.ts`, `e2e/flows/builder.spec.ts` |
| MB-03 | Add, remove, replace with suggested alternatives, reorder | 8.4 | 5 | DONE | `MenuBuilder` | `src/modules/menus/edit.test.ts`, `e2e/flows/builder.spec.ts` |
| MB-04 | Start empty, from template, or from saved menu | 8.4 | 5 | DONE | `/build/menu` | `tests/integration/saved-menus.test.ts`, `e2e/flows/builder.spec.ts` |
| MB-05 | Live price panel and menu preview | 8.4 | 5 | DONE | `PriceBreakdown` | `e2e/prices/prices.spec.ts` |
| MB-06 | Save, rename, duplicate, reopen, delete; offline-tolerant | 8.4 | 5 | DONE | `savedMenus` (D-049) | `tests/integration/saved-menus.test.ts`, `src/store/draft-sync.test.tsx`, `e2e/flows/builder.spec.ts` |
| MB-07 | Share by private revocable view link, WhatsApp | 8.4 | 5 | DONE | `shareLinks`, `/[locale]/r/[token]` | `tests/integration/menu-shares.test.ts` |
| MB-07.F | Share menu with family members | 8.4 | 9 | DONE | `shareMenuWithFamily`, `/account/events/[id]/family` | `tests/integration/guests-family.test.ts`, `e2e/flows/guests-family.spec.ts` |
| MB-08 | Undo last removal | 8.4 | 5 | DONE | Redux slice | `src/store/draft-sync.test.tsx`, `e2e/flows/builder.spec.ts` |
| MB-09 | Distance to next slab ("1 more item keeps the same rate") | 8.4 | 5 | DONE | engine hints | `src/core/pricing/engine.test.ts`, `src/core/pricing/rules.test.ts` |

## §9 Pricing engine

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| PRC-00 | One engine for catering, Catering Base Package, packages, BME and quotations; no price arithmetic elsewhere | 9 | 4 | DONE | `src/core/pricing` | `core/pricing/engine.test.ts`, `core/pricing/properties.test.ts` |
| PRC-01 | Pure functions: config + selection → breakdown | 9.1 | 4 | DONE | `core/pricing/index.ts` | `core/pricing/engine.test.ts`, `core/pricing/properties.test.ts` |
| PRC-02 | Browser preview; server recalculates before saving and wins; "price was updated" notice | 9.1 | 4, 5 | DONE | actions, builders | `tests/integration/saved-menus.test.ts`, `tests/integration/packages.test.ts` |
| PRC-03 | Browser config has selling prices only; costs from a separate server-only function | 9.1 | 4 | DONE | `getPublicPricingConfig`, `core/pricing/cost.ts` | `tests/security/forbidden-pricing.test.ts`, `tests/integration/pricing-config.test.ts`, `tests/integration/catalog-admin.test.ts` |
| PRC-04 | Each result includes the configuration version | 9.1 | 4 | DONE | D-017 | `core/pricing/engine.test.ts`, `core/pricing/properties.test.ts` |
| PRC-05 | Missing price never becomes zero or a guess | 9.1 | 4 | DONE | engine | `core/pricing/engine.test.ts`, `core/pricing/properties.test.ts` |
| RATE-01 | Lookup by catering type × item slab × guest slab | 9.2 | 4 | DONE | `core/pricing/catering.ts` | `core/pricing/engine.test.ts`, `tests/integration/pricing-config.test.ts` |
| RATE-02 | Seed item slabs (1–6 … 19+) and guest slabs (1–99 … 800+); owner edits | 9.2 | 4 | DONE | seed, `SlabEditor` | `core/pricing/slabs.test.ts`, `tests/integration/pricing-config.test.ts` |
| RATE-03 | Editor rejects gaps, overlaps, inverted ranges | 9.2 | 4 | DONE | `core/pricing/slabs.ts` | `core/pricing/slabs.test.ts`, `tests/integration/pricing-config.test.ts` |
| RATE-04 | Cell holds selling and internal cost per plate; both may be empty | 9.2 | 4 | DONE | `cateringConfigVersions` | `core/pricing/engine.test.ts`, `tests/integration/pricing-config.test.ts` |
| RATE-05 | "Any item count" cells (Serving Only) | 9.2 | 4 | DONE | engine | `core/pricing/engine.test.ts`, `tests/integration/pricing-config.test.ts` |
| RATE-06 | Lookup: exact slab → any → POR; never a neighbouring cell | 9.2 | 4 | DONE | engine | `core/pricing/engine.test.ts`, `tests/integration/pricing-config.test.ts` |
| RATE-07 | Spreadsheet-like grid per type with copy, % adjust, test calculator | 9.2 | 4 | DONE | `RateGrid`, `TestCalculator` | `components/admin/pricing/rate-screens.test.tsx`, `e2e/flows/owner-pricing.spec.ts` |
| RATE-08 | Saving creates a dated version; quotations keep their version | 9.2 | 4 | DONE | versions | `core/pricing/slabs.test.ts`, `tests/integration/pricing-config.test.ts` |
| CT-01 | FOOD_ONLY: food yes; serving only if customer adds it | 9.3 | 4 | DONE | engine | `core/pricing/engine.test.ts`, `core/pricing/properties.test.ts`, `tests/integration/pricing-config.test.ts` |
| CT-02 | SERVING_ONLY: no food cost, surcharges or dish charges; menu informational | 9.3 | 4 | DONE | engine | `core/pricing/engine.test.ts`, `core/pricing/properties.test.ts`, `tests/integration/pricing-config.test.ts` |
| CT-03 | FOOD_SERVING: serving included (default) or separate; shows "Included" or an amount, never both | 9.3 | 4 | DONE | engine | `core/pricing/engine.test.ts`, `core/pricing/properties.test.ts`, `tests/integration/pricing-config.test.ts` |
| CT-04 | COMPLETE: full service inclusions | 9.3 | 4 | DONE | engine (D-031) | `core/pricing/engine.test.ts`, `core/pricing/properties.test.ts`, `tests/integration/pricing-config.test.ts` |
| CT-05 | Component matrix per type: included / optional / not offered; SRV-04 pricing + "one per N guests" | 9.3 | 4 | DONE | `ComponentMatrix` | `core/pricing/engine.test.ts`, `core/pricing/properties.test.ts`, `tests/integration/pricing-config.test.ts` |
| CALC-01 | Calculation formula (per plate, food subtotal, serving, counters, add-ons, transport, discount, tax) | 9.4 | 4 | DONE | engine | `core/pricing/engine.test.ts`, `core/pricing/properties.test.ts`, `tests/integration/pricing-config.test.ts` |
| CALC-02 | Service zones with transport rule; missing rule → transport POR only | 9.4 | 4 | DONE | `serviceZones` | `core/pricing/engine.test.ts`, `core/pricing/properties.test.ts`, `tests/integration/pricing-config.test.ts` |
| CALC-03 | Discounts: % or fixed, cap, min order, dates, event types; best single automatic; manual in quotation; total ≥ 0 | 9.4 | 4, 7 | DONE | `discounts`, engine | `tests/integration/quotations.test.ts`, `tests/integration/quotation-packages.test.ts`, `e2e/flows/bookings.spec.ts` |
| CALC-04 | Tax off by default; GST rate and inclusive flag; own line | 9.4 | 4 | DONE | `settings.tax`, engine (D-034) | `core/pricing/engine.test.ts`, `tests/integration/pricing-config.test.ts` |
| RES-01 | Status `PRICED` / `PARTIAL` / `ON_REQUEST` | 9.5 | 4 | DONE | engine | `core/pricing/engine.test.ts`, `core/pricing/properties.test.ts` |
| RES-02 | PARTIAL shown as "₹1,14,000 + items on request" with items listed | 9.5 | 4, 5 | DONE | `PriceDisplay` | `e2e/prices/prices.spec.ts`, `e2e/flows/builder.spec.ts` |
| RES-03 | Live panel fields (items, counts, slab, per plate, guests, subtotals, counters, other, discount, final) | 9.5 | 5 | DONE | `PriceBreakdown` | `e2e/prices/prices.spec.ts`, `e2e/flows/builder.spec.ts` |
| RES-04 | Every total labelled "Estimate. Final price is confirmed in your quotation." | 9.5 | 5 | DONE | `PriceBreakdown` | `e2e/prices/prices.spec.ts`, `e2e/flows/builder.spec.ts` |
| PKP-01 | Package base price for a stated base set | 9.6 | 4, 5 | DONE | `core/pricing/package.ts` | `src/core/pricing/packages.test.ts`, `tests/integration/packages.test.ts`, `e2e/prices/prices.spec.ts` |
| PKP-02 | Uncustomised package costs exactly its base price | 9.6 | 4 | DONE | engine | `core/pricing/packages.test.ts`, `core/pricing/properties.test.ts` |
| PKP-03 | Step attribution order: menu, premium, type, guests, services; lines sum exactly | 9.6 | 4 | DONE | engine (D-032) | `core/pricing/packages.test.ts`, `core/pricing/properties.test.ts` |
| PKP-04 | Special per-plate rate stored as offset and carried through | 9.6 | 4 | DONE | D-033 | `core/pricing/packages.test.ts`, `core/pricing/properties.test.ts` |
| PKP-05 | Missing comparison rate → PARTIAL / ON_REQUEST | 9.6 | 4 | DONE | engine | `core/pricing/packages.test.ts`, `core/pricing/properties.test.ts` |
| PKP-06 | Required services not removable; optional removals show saving | 9.6 | 4, 5 | DONE | engine + customiser | `src/core/pricing/packages.test.ts`, `tests/integration/packages.test.ts`, `e2e/prices/prices.spec.ts` |
| PKP-07 | Lines shown (base, menu diff, guests, added, removed, quantity, upgrade, discount, additional, final) | 9.6 | 5 | DONE | `PackageCustomiser` | `src/core/pricing/packages.test.ts`, `tests/integration/packages.test.ts`, `e2e/prices/prices.spec.ts` |
| CASE-01 | Food Only, 10 items, 300 guests = ₹1,14,000; serving ₹0 | 9.7 | 4 | DONE | — | `core/pricing/engine.test.ts` ("required cases") |
| CASE-02 | 14 items = ₹1,44,000 | 9.7 | 4 | DONE | — | `core/pricing/engine.test.ts` ("required cases") |
| CASE-03 | Food + Serving = ₹1,68,000; serving "Included" | 9.7 | 4 | DONE | — | `core/pricing/engine.test.ts` ("required cases") |
| CASE-04 | Complete = ₹1,89,000 | 9.7 | 4 | DONE | — | `core/pricing/engine.test.ts` ("required cases") |
| CASE-05 | Serving Only + buffet + utensils: food ₹0; ₹33,500 | 9.7 | 4 | DONE | — | `core/pricing/engine.test.ts` ("required cases") |
| CASE-06 | Case 2 + serving staff: 12 staff, ₹9,600; ₹1,53,600 | 9.7 | 4 | DONE | — | `core/pricing/engine.test.ts` ("required cases") |
| CASE-07 | Food Only, 8 items, 50 guests = ₹20,000 | 9.7 | 4 | DONE | — | `core/pricing/engine.test.ts` ("required cases") |
| CASE-08 | Complete, 18 items, 800 guests, surcharges 60+40, fuchka counter, 5% capped ₹20,000 = ₹6,34,000 | 9.7 | 4 | DONE | — | `core/pricing/engine.test.ts` ("required cases") |
| CASE-09 | Case 1 + Zone B transport: PARTIAL ₹1,14,000 + transport on request | 9.7 | 4 | DONE | — | `core/pricing/engine.test.ts` ("required cases") |
| CASE-10 | 199 then 200 guests: ₹79,600 then ₹76,000 | 9.7 | 4 | DONE | — | `core/pricing/engine.test.ts` ("required cases") |
| CASE-11 | 100 and 500 guests: ₹40,000 and ₹1,80,000 | 9.7 | 4 | DONE | — | `core/pricing/engine.test.ts` ("required cases") |
| CASE-12 | Package base ₹1,35,000 → 14 items, 350 guests: +30,000 menu, +28,000 guests = ₹1,93,000 | 9.7 | 4, 5 | DONE | engine + customiser | `src/core/pricing/packages.test.ts`, `tests/integration/packages.test.ts`, `e2e/prices/prices.spec.ts` |
| CASE-13 | Case 12 + Complete: +30,000, +21,000 upgrade, +31,500 guests = ₹2,17,500 | 9.7 | 4, 5 | DONE | engine + customiser | `src/core/pricing/packages.test.ts`, `tests/integration/packages.test.ts`, `e2e/prices/prices.spec.ts` |
| HINT-01 | Hint when crossing a guest slab lowers the total ("One more guest moves you to a lower rate.") | 9.7 | 4, 5 | DONE | engine hints | `src/core/pricing/engine.test.ts`, `src/core/pricing/rules.test.ts` |
| PTEST-01 | Property: lines always sum to the total | 9.7 | 4 | DONE | — | `core/pricing/engine.test.ts`, `core/pricing/properties.test.ts`, `core/pricing/rules.test.ts` |
| PTEST-02 | No food line can exist in Serving Only | 9.7 | 4 | DONE | — | `core/pricing/engine.test.ts`, `core/pricing/properties.test.ts`, `core/pricing/rules.test.ts` |
| PTEST-03 | No automatic serving in Food Only | 9.7 | 4 | DONE | — | `core/pricing/engine.test.ts`, `core/pricing/properties.test.ts`, `core/pricing/rules.test.ts` |
| PTEST-04 | Browser and server results match | 9.7 | 4, 5 | DONE | — | `tests/integration/saved-menus.test.ts`, `tests/integration/packages.test.ts` |
| PTEST-05 | Original package template unchanged after customising | 9.7 | 4, 5 | DONE | — | `tests/integration/packages.test.ts`, `e2e/prices/prices.spec.ts` |
| PTEST-06 | Slab boundaries | 9.7 | 4 | DONE | — | `core/pricing/engine.test.ts`, `core/pricing/properties.test.ts`, `core/pricing/rules.test.ts` |
| PTEST-07 | Empty cells | 9.7 | 4 | DONE | — | `core/pricing/engine.test.ts`, `core/pricing/properties.test.ts`, `core/pricing/rules.test.ts` |
| PTEST-08 | Negative, zero and very large quantities | 9.7 | 4 | DONE | — | `core/pricing/engine.test.ts`, `core/pricing/properties.test.ts`, `core/pricing/rules.test.ts` |

## §10 Packages

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| PKG-01 | Categories Basic/Classic/Premium/Luxury/Custom; six event types; owner adds event types | 10 | 3, 5 | DONE | `eventTypes` (seeded in 3), `packages` | `e2e/flows/owner-packages.spec.ts`, `tests/integration/packages.test.ts` |
| PKG-02 | Catering Base Package seeded unpriced and unpublished; catering only; bookable alone | 10 | 5 | DONE | seed, `/build/package/[slug]` | `event.spec.ts` (one service, catering alone), `prices.spec.ts` (package) |
| PKG-03 | Unlimited packages with all listed fields | 10 | 5 | DONE | `/admin/packages/[id]/builder` | `e2e/flows/owner-packages.spec.ts`, `tests/integration/packages.test.ts` |
| PKG-04 | Customisation rules: changeable parts, min/max guests, required services | 10 | 5 | DONE | `packages.customisation` | `tests/integration/packages.test.ts` |
| PKG-05 | Customer changes: dishes, premium, guests, type, counters, staff, utensils, buffet, decoration theme, other services, special requirements | 10 | 5 | DONE | `PackageCustomiser` | `tests/integration/packages.test.ts`, `e2e/prices/prices.spec.ts` |
| PKG-06 | Customising creates own copy; template unchanged; "This package was updated" keep/refresh | 10 | 5 | DONE | `events.package` | `tests/integration/packages.test.ts`, `e2e/prices/prices.spec.ts` |
| PKG-07 | Owner warning when base price is below internal cost | 10 | 5 | DONE | package builder | `tests/integration/packages.test.ts` |

## §11 Build My Own Event

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| WIZ-00 | 10-step wizard; revisitable after step 1; unselected service steps skipped | 11 | 6 | DONE | `EventWizard` | `e2e/flows/event.spec.ts` at every size in both languages; `src/modules/events/wizard.test.ts` |
| WIZ-01 | Step 1 Event details (type, date, times, venue, location, guests, duration, indoor/outdoor, diet, requirements) | 11 | 6 | DONE | wizard step | `e2e/flows/event.spec.ts` at every size in both languages; `src/modules/events/wizard.test.ts` |
| WIZ-02 | Step 2 Budget: exact, range or per person; flexible or strict | 11 | 6 | DONE | wizard step | `e2e/flows/event.spec.ts` at every size in both languages; `src/modules/events/wizard.test.ts` |
| WIZ-03 | Step 3 Services: choose from all services | 11 | 6 | DONE | wizard step | `e2e/flows/event.spec.ts` at every size in both languages; `src/modules/events/wizard.test.ts` |
| WIZ-04 | Step 4 Catering: type, menu builder, guests, food, premium, serving, counters | 11 | 6 | DONE | wizard step reusing `MenuBuilder` | `e2e/flows/event.spec.ts` at every size in both languages; `src/modules/events/wizard.test.ts` |
| WIZ-05 | Step 5 Decoration: theme, stage, flowers, lighting, entrance, mandap | 11 | 6 | DONE | wizard step | `e2e/flows/event.spec.ts` at every size in both languages; `src/modules/events/wizard.test.ts` |
| WIZ-06 | Step 6 Other services: photo, video, makeup, mocktail, DJ, tent, furniture, staff, transport | 11 | 6 | DONE | wizard step | `e2e/flows/event.spec.ts` at every size in both languages; `src/modules/events/wizard.test.ts` |
| WIZ-07 | Step 7 Add-ons: return gifts, invitations, extra counters, special arrangements | 11 | 6 | DONE | wizard step | `e2e/flows/event.spec.ts` at every size in both languages; `src/modules/events/wizard.test.ts` |
| WIZ-08 | Step 8 Live budget summary vs budget | 11 | 6 | DONE | `BudgetMeter` | `e2e/flows/event.spec.ts` at every size in both languages; `src/modules/events/wizard.test.ts` |
| WIZ-09 | Step 9 Final preview | 11 | 6 | DONE | wizard step | `e2e/flows/event.spec.ts` at every size in both languages; `src/modules/events/wizard.test.ts` |
| WIZ-10 | Step 10 Save draft, reopen, edit, share, request quotation, submit enquiry | 11 | 6 | DONE | wizard step | sending and reopening in `event.spec.ts`; private link in `tests/integration/customer-overview.test.ts` |
| BME-01 | Autosave: browser at once, server when signed in; "Saved" only after server confirms | 11 | 6 | DONE | D-049 | `event.spec.ts` (saved without pressing anything, offline, ended session), `src/store/draft-sync.test.tsx` |
| BME-02 | Running total visible from step 3 | 11 | 6 | DONE | `PriceSummaryBar` | `e2e/prices/prices.spec.ts` (TP-03) |
| BME-03 | Over budget: amount over + Budget Optimizer; strict warns, never blocks | 11 | 6 | DONE | wizard | `e2e/prices/prices.spec.ts` (TP-03) |
| BME-04 | Future dates, owner minimum notice, events past midnight | 11 | 6 | DONE | `core/dates.ts` (D-015) | `tests/integration/event-plans.test.ts`, `src/core/dates.test.ts` |
| BME-05 | Blocked or full date: "Please check with us for this date", enquiry still allowed | 11 | 6 | DONE | availability (D-074) | `tests/integration/event-plans.test.ts`, `src/core/dates.test.ts` |
| BME-06 | Submit: enquiry number, booking case, frozen copy, confirmation page | 11 | 6 | DONE | `submitEnquiry`, `/build/submitted/[n]` | `tests/integration/event-plans.test.ts`, `event.spec.ts` (double tap, one booking) |
| BME-07 | Single-service booking without the wizard | 11 | 6 | DONE | `/build/service/[service]` | `event.spec.ts` (one service, catering alone), `prices.spec.ts` (package) |

## §12 Customer panel

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| CUS-00 | Navigation: Dashboard, All Services, Packages, Build My Own Event, Budget Planner, Menu Builder, Gallery, My Bookings, Notifications, My Account | 12 | 2, 6 | DONE | `components/panel/panel-shell.tsx` (home, account and notifications so far) | `e2e/flows/event.spec.ts` (the panel leads everywhere) |
| CUS-01 | Registration: name, email, phone, password; email OTP; phone validated, labelled unverified for owner | 12 | 2 | DONE | `/[locale]/register`, `/verify-email` | `registration.test.ts`, `e2e/flows/accounts.spec.ts` |
| CUS-02 | Sign-in by password or email OTP; forgot password by OTP | 12 | 2 | DONE | `/[locale]/login`, `/forgot-password` | `sign-in.test.ts`, `e2e/flows/accounts.spec.ts` |
| CUS-03 | Profile: details, saved addresses, language, notification choices, change password, sign out other devices, request deletion | 12 | 2 | DONE | `/[locale]/account/profile` | `customer-profile.test.ts`, `e2e/flows/accounts.spec.ts` |
| CUS-04 | Dashboard: upcoming, totals, pending quotations, confirmed, payments, due, notifications, saved packages and menus; start screen for new customers | 12 | 6, 7, 8 | DONE | `/[locale]/account` | `tests/integration/customer-overview.test.ts`, `event.spec.ts` |
| CUS-05 | Budget Planner: budget, split by service, planned vs estimated, optimizer | 12 | 6 | DONE | `/[locale]/account/budget` | `event.spec.ts`, `src/modules/events/division.test.ts` |
| CUS-06 | My Bookings: history, upcoming, ID, status timeline, services, menu, documents | 12 | 6, 7 | IN PROGRESS | `/[locale]/account/bookings` | `e2e/flows/bookings.spec.ts`; receipts and quotations are the documents, `e2e/flows/payments.spec.ts` |
| CUS-07 | Quotations: view, revisions with highlighted differences, request changes, accept or reject with reason | 12 | 7 | DONE | quotation view | `tests/integration/quotations.test.ts`, `tests/integration/quotation-packages.test.ts`, `e2e/flows/bookings.spec.ts` |
| CUS-08 | Payments: advance, partial, due, history, receipts, UPI | 12 | 8 | DONE | `/account/bookings/[id]/payments` | `e2e/flows/payments.spec.ts` |
| CUS-09 | Cancellation request with reason; policy and status | 12 | 7 | DONE | `/account/bookings/[id]/cancel` | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| CUS-09.R | Refund status on cancelled bookings | 12 | 8 | DONE | `/account/bookings/[id]`, `/account/bookings/[id]/payments` | `e2e/flows/payments.spec.ts` |
| CUS-10 | Reviews after completion: overall, per service, text, photos, event type | 12 | 9 | DONE | `/account/bookings/[id]/review` | `tests/integration/reviews.test.ts`, `e2e/flows/bookings.spec.ts` |
| CUS-11 | Saved items: events, packages, menus | 12 | 6 | DONE | `/account/saved` | `event.spec.ts` |
| CUS-11.D | Saved items: designs and invitations | 12 | 9 | DONE | `/account/saved` | `e2e/flows/designs.spec.ts`, `e2e/flows/design-studio.spec.ts` |
| CUS-12 | Family members (see §14.11) | 12 | 9 | DONE | `/account/events/[id]/family` | `tests/integration/guests-family.test.ts`, `e2e/flows/guests-family.spec.ts` |
| CUS-13 | WhatsApp contact on every booking with booking number prefilled | 12 | 6 | DONE | booking page | on each booking when the owner has entered a WhatsApp number; not opened in a browser test |
| CUS-PRIV | Customers never see internal cost, vendor rate, margin, profit, commission or partner data (pages, source, network) | 12 | 2, every | IN PROGRESS | queries, D-101 | `forbidden-fields.test.ts`, `e2e/security/forbidden.spec.ts` |

## §13 Vendor panel

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| VEN-01 | Registration (business info, contact, services, areas, OTP, password); statuses pending/approved/rejected with reason/suspended | 13 | 2 | DONE | `/[locale]/vendor-register`, `/[locale]/vendor`, `/admin/vendors/[id]` | `registration.test.ts`, `people-admin.test.ts`, `e2e/flows/owner-people.spec.ts` |
| VEN-02 | Private documents visible to that vendor and owner via expiring links; no typed identity numbers | 13 | 2 | DONE | `/[locale]/vendor/documents`, `/api/files/[assetId]` (D-096) | `uploads.test.ts`, `e2e/flows/owner-people.spec.ts` |
| VEN-03 | Dashboard: new assignments, pending, accepted, upcoming, completed, pending payments, notifications | 13 | 7 | DONE | `/[locale]/vendor` | `tests/integration/vendor-panel.test.ts`, `tests/integration/booking-journey.test.ts`, `e2e/flows/bookings.spec.ts` |
| VEN-04 | My Services and Rate Card; changes need owner approval; never affect customer prices | 13 | 7 | DONE | `/vendor/services`, `vendorRateCards` | `tests/integration/vendor-panel.test.ts`, `tests/security/forbidden-vendor-panel.test.ts`, `e2e/flows/vendor-panel.spec.ts` |
| VEN-05 | Availability calendar (available/busy/blocked); assignments mark dates; clash warning | 13 | 7 | DONE | `/vendor/calendar` | `tests/integration/vendor-panel.test.ts`, `tests/integration/booking-journey.test.ts`, `e2e/flows/bookings.spec.ts` |
| VEN-06 | Service areas; portfolio public only after owner approval | 13 | 7 | DONE | `/vendor/areas`, `/vendor/portfolio` | `tests/integration/vendor-panel.test.ts`, `tests/integration/booking-journey.test.ts`, `e2e/flows/bookings.spec.ts` |
| VEN-07 | Assignments: accept, reject with reason, quote (amount, breakdown, notes, validity), revise | 13 | 7 | DONE | `/vendor/assignments/[id]` | `tests/integration/vendor-panel.test.ts`, `tests/integration/booking-journey.test.ts`, `e2e/flows/bookings.spec.ts` |
| VEN-08 | Booking details incl. customer first name; phone only after confirmation and owner permission | 13 | 7 | DONE | vendor DTO | `tests/integration/vendor-panel.test.ts`, `tests/integration/booking-journey.test.ts`, `e2e/flows/bookings.spec.ts` |
| VEN-09 | Progress updates and completion photos | 13 | 7 | DONE | `trackerUpdates` | `tests/integration/vendor-panel.test.ts`, `tests/integration/booking-journey.test.ts`, `e2e/flows/bookings.spec.ts` |
| VEN-10 | Payment status and history | 13 | 8 | DONE | `/vendor/payments` | `e2e/flows/bookings.spec.ts` |
| VEN-10.F | Customer feedback on their service | 13 | 9 | DONE | `/vendor/feedback` | `tests/integration/reviews.test.ts`, `e2e/flows/bookings.spec.ts` |
| VEN-10.P | Performance: jobs completed, acceptance rate, average rating | 13 | 7 | DONE | `/vendor`, `/vendor/feedback` | `tests/integration/vendor-panel.test.ts`, `tests/integration/booking-journey.test.ts`, `e2e/flows/bookings.spec.ts`, `tests/integration/reviews.test.ts` |
| VEN-11 | Notifications and account settings | 13 | 2 | DONE | `/[locale]/vendor/notifications`, `/[locale]/vendor/profile` | `notifications.test.ts`, `e2e/flows/owner-people.spec.ts` |
| VEN-PRIV | Vendors never see other vendors, business profit, customer selling price or totals, or price controls | 13 | 2, 7 | DONE | queries, guards, D-101 | `tests/integration/vendor-panel.test.ts`, `tests/integration/booking-journey.test.ts`, `e2e/flows/bookings.spec.ts` |

## §14 Customer attraction features

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| AI-01 | Inputs: event type, theme, budget, colours, indoor/outdoor, optional reference image, free text | 14.1 | 9 | DONE | `/account/design-studio`, `idea-form.tsx` | `e2e/flows/design-idea.spec.ts` (with a stand-in for the service) |
| AI-02 | Output: concept name and story, palette, decoration plan by area, menu mood, matching services; customer's language | 14.1 | 9 | DONE | `src/modules/concepts/reply.ts` | `src/modules/concepts/reply.test.ts` |
| AI-03 | Images are real gallery photos and theme illustrations chosen by tags; no generated photos | 14.1 | 9 | DONE | `suitablePictures` in `src/core/concepts.ts` | `src/core/concepts.test.ts`, `e2e/flows/design-studio.spec.ts` |
| AI-04 | Suggested services must match catalogue (Zod); unknown discarded; prices only from engine | 14.1 | 9 | DONE | `src/modules/concepts/reply.ts` | `src/modules/concepts/reply.test.ts`, `tests/integration/design-studio.test.ts` |
| AI-05 | Labelled "AI-assisted idea"; edit, save, send to wizard | 14.1 | 9 | DONE | `look-editor.tsx`, `src/modules/events/start.ts` | `tests/integration/design-studio.test.ts`, `e2e/flows/design-studio.spec.ts`, `e2e/flows/design-idea.spec.ts` |
| AI-06 | Manual Theme Planner when no key, error or limit reached; same save/use steps; no AI wording | 14.1 | 9 | DONE | `look-planner.tsx` | `tests/integration/design-studio.test.ts`, `e2e/flows/design-studio.spec.ts` (runs without a key) |
| AI-07 | Owner-configurable limits per customer and per day; outside-AI notice before image upload; no personal details | 14.1 | 9 | DONE | `settings.ai`, `src/modules/concepts/assist.ts` | `tests/integration/design-studio.test.ts`, `e2e/flows/design-studio.spec.ts`, `e2e/flows/design-idea.spec.ts` |
| OPT-01 | Budget Optimizer inputs: budget, guests, event type, must-have / nice-to-have | 14.2 | 6 | DONE | `OptimizerSuggestions` | `optimizer.test.ts`, `tiers.test.ts`, `prices.spec.ts`; "another package" is a link in the package customiser (D-258) |
| OPT-02 | Options: change catering type, swap premium dishes, lower item slab, other package tier, drop optional services | 14.2 | 6 | DONE | `modules/events/optimizer.ts` | `optimizer.test.ts`, `tiers.test.ts`, `prices.spec.ts`; "another package" is a link in the package customiser (D-258) |
| OPT-03 | Every suggestion priced by the engine with exact saving | 14.2 | 6 | DONE | optimizer | `optimizer.test.ts`, `tiers.test.ts`, `prices.spec.ts`; "another package" is a link in the package customiser (D-258) |
| OPT-04 | Apply with one tap, with undo | 14.2 | 6 | DONE | wizard | `optimizer.test.ts`, `tiers.test.ts`, `prices.spec.ts`; "another package" is a link in the package customiser (D-258) |
| OPT-05 | POR never presented as fitting; not called AI | 14.2 | 6 | DONE | optimizer, copy | `optimizer.test.ts`, `tiers.test.ts`, `prices.spec.ts`; "another package" is a link in the package customiser (D-258) |
| MD-01 | Saved menu → menu card in Bengali, English or both | 14.3 | 9 | DONE | `MenuCardEditor` | `src/modules/designs/components/cards.test.tsx`, `e2e/flows/designs.spec.ts` |
| MD-02 | At least 6 original templates | 14.3 | 9 | DONE | `modules/designs/menu-templates` | `src/modules/designs/components/cards.test.tsx`, `e2e/flows/designs.spec.ts` |
| MD-03 | Edit title, names, date, message, colours | 14.3 | 9 | DONE | editor | `src/modules/designs/components/cards.test.tsx`, `e2e/flows/designs.spec.ts` |
| MD-04 | Preview, save, share link, image download, print/save as PDF | 14.3 | 9 | DONE | `/print/menu-card/[id]` | `src/modules/designs/components/cards.test.tsx`, `e2e/flows/designs.spec.ts` |
| INV-01 | At least 8 original invitation templates in Bengali and English across event types | 14.4 | 9 | DONE | `modules/designs/invitation-templates` | `src/modules/designs/components/cards.test.tsx`, `e2e/flows/designs.spec.ts` |
| INV-02 | Custom text, event details, optional photo | 14.4 | 9 | DONE | `InvitationEditor` | `src/modules/designs/components/cards.test.tsx`, `e2e/flows/designs.spec.ts` |
| INV-03 | Preview, save, share, image and PDF export | 14.4 | 9 | DONE | `/print/invitation/[id]` | `src/modules/designs/components/cards.test.tsx`, `e2e/flows/designs.spec.ts` |
| INV-04 | Carries RSVP link and QR code | 14.4 | 9 | DONE | `InvitationEditor`, `modules/guests/card.ts` | `tests/integration/guests-family.test.ts`, `e2e/flows/guests-family.spec.ts`, `cards.test.tsx` |
| GALF-01 | Real Event Gallery feature = PUB-08 + §18.1 | 14.5 | 3 | DONE | `/[locale]/gallery`, `/admin/gallery` | GAL rows, `e2e/site/pages.spec.ts` |
| RSVP-01 | Guest list: add, CSV import, paste from a list; groups | 14.6 | 9 | DONE | `modules/guests`, `core/guests.ts` | `core/guests.test.ts`, `tests/integration/guests-family.test.ts`, `e2e/flows/guests-family.spec.ts` |
| RSVP-02 | Invitation status, RSVP, attendance, confirmed guest count | 14.6 | 9 | DONE | `GuestScreen` | `tests/integration/guests-family.test.ts`, `e2e/flows/guests-family.spec.ts` |
| RSVP-03 | Private no-login link per guest/family: attending, number, food, message | 14.6 | 9 | DONE | `/[locale]/r/[token]` | `tests/integration/guests-family.test.ts`, `e2e/flows/guests-family.spec.ts` |
| RSVP-04 | Attendance check-in on the day | 14.6 | 9 | DONE | `GuestItem` | `tests/integration/guests-family.test.ts`, `e2e/flows/guests-family.spec.ts` |
| RSVP-05 | Catering quantity adjustment: draft update before confirmation, change request after; never changes price by itself | 14.6 | 9 | DONE | `takeConfirmedCount` | `tests/integration/guests-family.test.ts`, `e2e/flows/guests-family.spec.ts` |
| RSVP-06 | Status "Link shared", "Opened" only when really opened | 14.6 | 9 | DONE | `guestStatus`, `RecordOpened` (D-048) | `tests/integration/guests-family.test.ts`, `e2e/flows/guests-family.spec.ts` |
| TL-01 | Tasks generated backwards from event date (booking, advance, catering, decoration, vendor confirmation, final payment, day prep) | 14.7 | 9 | DONE | `src/core/planning.ts`, `/account/events/[eventId]/timeline` | `src/core/planning.test.ts`, `tests/integration/timeline.test.ts` |
| TL-02 | Owner edits the default template | 14.7 | 9 | DONE | `/admin/settings/timeline` | `tests/integration/timeline.test.ts` |
| TL-03 | Customers add tasks, mark done, assign to family | 14.7 | 9 | DONE | `/account/events/[eventId]/timeline` | `tests/integration/timeline.test.ts`, `e2e/flows/guests-family.spec.ts` |
| TL-04 | Tasks linked to real events complete themselves | 14.7 | 9 | DONE | `AUTO_RULES` in `src/core/planning.ts` | `src/core/planning.test.ts`, `tests/integration/timeline.test.ts` |
| THM-01 | Six themes with story, palette, décor ideas, services, real tagged photos | 14.8 | 3 | DONE | `src/modules/themes`, `/[locale]/themes` | `e2e/site/pages.spec.ts`, `e2e/site/owner-website.spec.ts`; real photos appear when the owner tags them |
| THM-02 | Illustrations labelled as inspiration | 14.8 | 3 | DONE | theme pages, design studio | `e2e/flows/design-studio.spec.ts` |
| THM-03 | "Use this theme" sends it to the wizard | 14.8 | 3, 6 | DONE | button shown from Phase 6 | `event.spec.ts` |
| TST-01 | Tasting request: vendor or kitchen, date, time, participants, menu, charge, availability | 14.9 | 9 | DONE | `/account/tastings` | `tests/integration/tastings.test.ts`, `e2e/flows/tastings.spec.ts` |
| TST-02 | Owner approves, proposes another time or declines | 14.9 | 9 | DONE | `/admin/bookings/tastings` | `src/core/tastings.test.ts`, `tests/integration/tastings.test.ts`, `e2e/flows/tastings.spec.ts` |
| TST-03 | Reminder before the date | 14.9 | 9 | DONE | daily job, `remindTastings()` | `tests/integration/tastings.test.ts` |
| TST-04 | Charge recorded as a payment | 14.9 | 9 | DONE | `payments` (D-037, D-310) | `tests/integration/tastings.test.ts`, `src/core/tastings.test.ts` |
| TST-05 | Setting to deduct it from the final bill | 14.9 | 9 | DONE | `settings.tasting`, `/admin/settings` | `tests/integration/tastings.test.ts` |
| CMP-01 | Compare up to 3 (desktop) / 2 (mobile): portfolio, services, availability on date, area, price, genuine reviews | 14.10 | 9 | DONE | `/[locale]/compare` | `tests/integration/compare-vendors.test.ts`, `e2e/flows/compare.spec.ts` |
| CMP-02 | Only approved, owner-published vendors | 14.10 | 9 | DONE | `modules/vendors/public.ts` (D-305) | `tests/integration/compare-vendors.test.ts` |
| CMP-03 | Price = owner public "from" price or POR (IMP-09) | 14.10 | 9 | DONE | vendor public DTO | `tests/integration/compare-vendors.test.ts` |
| CMP-04 | Preferred vendor passed on with the enquiry | 14.10 | 6, 9 | DONE | `events.preferredVendorIds` (D-308) | `tests/integration/compare-vendors.test.ts`, `e2e/flows/compare.spec.ts` |
| CMP-05 | Featured Vendors first, labelled "Featured" | 14.10 | 9 | DONE | `/admin/vendors/featured` | `tests/integration/compare-vendors.test.ts`, `e2e/flows/compare.spec.ts` |
| FAM-01 | Invite by email; person signs in or creates a customer account | 14.11 | 9 | DONE | `/[locale]/invite/[token]` | `tests/integration/guests-family.test.ts`, `e2e/flows/guests-family.spec.ts` |
| FAM-02 | Permissions: view, comment, edit | 14.11 | 9 | DONE | `openEvent()` | `tests/integration/guests-family.test.ts`, `e2e/flows/guests-family.spec.ts` |
| FAM-03 | Only event owner submits, accepts, cancels, sees payments, unless budget shared | 14.11 | 9 | DONE | `openEvent()`, `getEventMoney` | `tests/integration/guests-family.test.ts`, `e2e/flows/guests-family.spec.ts` |
| FAM-04 | Shared plan, menu suggestions (accept/decline), comments, shared budget, activity history | 14.11 | 9 | DONE | `eventComments`, `eventActivityLogs` | `tests/integration/guests-family.test.ts`, `e2e/flows/guests-family.spec.ts` |
| FAM-05 | Remove a member at any time | 14.11 | 9 | DONE | family page | `tests/integration/guests-family.test.ts`, `e2e/flows/guests-family.spec.ts` |
| FAM-06 | View-only member cannot edit by calling the server directly | 14.11 | 9 | DONE | `openEvent()` | `tests/integration/guests-family.test.ts`, `e2e/flows/guests-family.spec.ts` |
| TRK-01 | Steps: vendor arrived, decoration done, catering ready, photographer arrived, food service started, completed; only relevant steps | 14.12 | 9 | DONE | `src/modules/assignments/tracker-queries.ts` | `tests/integration/tracker.test.ts`, `e2e/flows/bookings.spec.ts` |
| TRK-02 | Only owner or assigned vendor updates; time and optional photo | 14.12 | 9 | DONE | `src/modules/assignments/tracker.ts` | `tests/integration/tracker.test.ts`, `tests/security/forbidden-bookings.test.ts` |
| TRK-03 | Owner correction, logged | 14.12 | 9 | DONE | `trackerUpdates.correctsId` | `tests/integration/tracker.test.ts` |
| TRK-04 | "Updated 2 minutes ago", 15 s polling; no live-streaming claim | 14.12 | 9 | DONE | `/api/poll/tracker/[bookingId]` | `tests/integration/tracker.test.ts`, `e2e/flows/bookings.spec.ts` |

## §15.1 Owner panel

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| ADM-NAV-00 | 30 items grouped into 8 groups, usable on a phone | 15.1 | 2 | DONE | `components/admin/admin-shell.tsx`, `admin-nav.ts` | `e2e/flows/accounts.spec.ts` at 360 px |
| ADM-NAV-01 | Dashboard | 15.1 | 2, 8 | DONE | `/admin` | `tests/integration/accounts.test.ts`, `e2e/flows/payments.spec.ts` |
| ADM-NAV-02 | Enquiries | 15.1 | 3, 6 | DONE | `/admin/enquiries` | `e2e/flows/bookings.spec.ts` |
| ADM-NAV-03 | Quotations | 15.1 | 7 | DONE | `/admin/quotations` | `tests/integration/quotations.test.ts`, `tests/integration/quotation-packages.test.ts`, `e2e/flows/bookings.spec.ts` |
| ADM-NAV-04 | Bookings | 15.1 | 7 | DONE | `/admin/bookings` | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| ADM-NAV-05 | Vendor Assignments | 15.1 | 7 | DONE | `/admin/assignments` | `tests/integration/vendor-panel.test.ts`, `tests/integration/booking-journey.test.ts`, `e2e/flows/bookings.spec.ts` |
| ADM-NAV-06 | Customers | 15.1 | 2 | DONE | `/admin/customers` | `e2e/flows/owner-people.spec.ts` |
| ADM-NAV-07 | Services | 15.1 | 3, 4 | DONE | `/admin/services` | `e2e/flows/owner-pricing.spec.ts` |
| ADM-NAV-08 | Service Categories | 15.1 | 3 | DONE | `/admin/service-categories` | `e2e/flows/owner-pricing.spec.ts` |
| ADM-NAV-09 | Packages | 15.1 | 5 | DONE | `/admin/packages` | `e2e/flows/owner-packages.spec.ts`, `tests/integration/packages.test.ts` |
| ADM-NAV-10 | Package Builder | 15.1 | 5 | DONE | `/admin/packages/[id]/builder` | `e2e/flows/owner-packages.spec.ts`, `tests/integration/packages.test.ts` |
| ADM-NAV-11 | Menu Builder | 15.1 | 4 | DONE | `/admin/menus` | `e2e/flows/owner-pricing.spec.ts` |
| ADM-NAV-12 | Pricing Management | 15.1 | 4 | DONE | `/admin/pricing` (D-043) | `e2e/flows/owner-pricing.spec.ts` |
| ADM-NAV-13 | Catering Management | 15.1 | 4 | DONE | `/admin/catering` | `e2e/flows/owner-pricing.spec.ts` |
| ADM-NAV-14 | Catering Pricing Manager | 15.1 | 4 | DONE | `/admin/catering/pricing` | `e2e/flows/owner-pricing.spec.ts` |
| ADM-NAV-15 | Vendors | 15.1 | 2 | DONE | `/admin/vendors` | `e2e/flows/owner-people.spec.ts` |
| ADM-NAV-16 | Featured Vendors | 15.1 | 9 | DONE | `/admin/vendors/featured` | `e2e/flows/compare.spec.ts` |
| ADM-NAV-17 | Commissions & Vendor Costs | 15.1 | 8 | DONE | `/admin/commissions` | `e2e/flows/bookings.spec.ts`, `e2e/flows/payments.spec.ts` |
| ADM-NAV-18 | Payments | 15.1 | 7, 8 | DONE | `/admin/payments` | `e2e/flows/payments.spec.ts` |
| ADM-NAV-19 | Expenses | 15.1 | 8 | DONE | `/admin/expenses` | `e2e/flows/owner-money.spec.ts` |
| ADM-NAV-20 | Partnership Financial Reports | 15.1 | 8 | DONE | `/admin/partners` | `e2e/flows/owner-money.spec.ts` |
| ADM-NAV-21 | Profit & Loss | 15.1 | 8 | DONE | `/admin/profit-loss` | `e2e/flows/payments.spec.ts` |
| ADM-NAV-22 | Reports | 15.1 | 8 | DONE | `/admin/reports` | `e2e/flows/payments.spec.ts` |
| ADM-NAV-23 | Gallery | 15.1 | 3 | DONE | `/admin/gallery` | `e2e/site/owner-website.spec.ts` |
| ADM-NAV-24 | Reviews | 15.1 | 3, 9 | DONE | `/admin/reviews` | `tests/integration/reviews.test.ts`, `e2e/flows/bookings.spec.ts` |
| ADM-NAV-25 | Referrals | 15.1 | 8 | DONE | `/admin/referrals` | `e2e/flows/payments.spec.ts` |
| ADM-NAV-26 | Notifications | 15.1 | 2 | DONE | `/admin/notifications` | `e2e/flows/accounts.spec.ts` |
| ADM-NAV-27 | Settings | 15.1 | 2 | DONE | `/admin/settings` | `e2e/flows/owner-business.spec.ts` |
| ADM-NAV-28 | Business Profile | 15.1 | 2, 3 | IN PROGRESS | `/admin/business-profile` | `e2e/flows/owner-business.spec.ts` |
| ADM-NAV-29 | Security & Permissions | 15.1 | 2 | DONE | `/admin/security` | `e2e/flows/owner-business.spec.ts`, `e2e/last/owner-security.spec.ts` |
| ADM-NAV-30 | Backup & Export | 15.1 | 8, 10 | PLANNED | `/admin/backup` | e2e + restore test |
| ADM-01 | Dashboard metrics, monthly revenue chart, booking analytics, "Needs attention" list; every number opens its list and explains its definition | 15.1 | 8 | DONE | `/admin` | `tests/integration/accounts.test.ts`, `e2e/flows/payments.spec.ts` |
| ADM-02.a | Customers: add, edit, view, block | 15.1 | 2 | DONE | `/admin/customers` | `people-admin.test.ts`, `e2e/flows/owner-people.spec.ts` |
| ADM-02.b | Vendors: add, edit, approve, reject | 15.1 | 2 | DONE | `/admin/vendors` | `people-admin.test.ts`, `e2e/flows/owner-people.spec.ts` |
| ADM-02.c | Services: add, edit, delete (archive), activate | 15.1 | 3, 4 | DONE | `/admin/services` | `e2e/flows/owner-pricing.spec.ts` |
| ADM-02.d | Categories | 15.1 | 3 | DONE | `/admin/service-categories` | `e2e/flows/owner-pricing.spec.ts` |
| ADM-02.e | Packages and customisation rules | 15.1 | 5 | DONE | `/admin/packages` | `e2e/flows/owner-packages.spec.ts`, `tests/integration/packages.test.ts` |
| ADM-02.f | Menus | 15.1 | 4 | DONE | `/admin/menus` | `e2e/flows/owner-pricing.spec.ts` |
| ADM-02.g | Food, catering and guest slab pricing | 15.1 | 4 | DONE | `/admin/catering/*` | `e2e/flows/owner-pricing.spec.ts` |
| ADM-02.h | Vendor rates | 15.1 | 7 | DONE | `/admin/vendors/[id]` rate cards | `tests/integration/vendor-panel.test.ts`, `tests/integration/booking-journey.test.ts`, `e2e/flows/bookings.spec.ts` |
| ADM-02.i | Service availability | 15.1 | 4 | DONE | service form | `e2e/flows/owner-pricing.spec.ts` |
| ADM-02.j | Quotations | 15.1 | 7 | DONE | `/admin/quotations` | `tests/integration/quotations.test.ts`, `tests/integration/quotation-packages.test.ts`, `e2e/flows/bookings.spec.ts` |
| ADM-02.k | Booking approval | 15.1 | 7 | DONE | `/admin/bookings/[id]` | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| ADM-02.l | Vendor assignment | 15.1 | 7 | DONE | `/admin/assignments` | `tests/integration/vendor-panel.test.ts`, `tests/integration/booking-journey.test.ts`, `e2e/flows/bookings.spec.ts` |
| ADM-02.m | Payments | 15.1 | 8 | DONE | `/admin/payments` | `e2e/flows/payments.spec.ts` |
| ADM-02.n | Expenses | 15.1 | 8 | DONE | `/admin/expenses` | `e2e/flows/owner-money.spec.ts` |
| ADM-02.o | Reports | 15.1 | 8 | DONE | `/admin/reports` | `tests/integration/accounts.test.ts`, `e2e/flows/payments.spec.ts` |
| ADM-02.p | Gallery | 15.1 | 3 | DONE | `/admin/gallery` | `e2e/site/owner-website.spec.ts` |
| ADM-02.q | Reviews | 15.1 | 9 | DONE | `/admin/reviews` | `tests/integration/reviews.test.ts`, `e2e/flows/bookings.spec.ts` |
| ADM-02.r | Notifications | 15.1 | 2 | DONE | `/admin/notifications` | `notifications.test.ts`, `e2e/flows/accounts.spec.ts` |
| ADM-02.s | Business profile with logo, contact and address | 15.1 | 2 | DONE | `/admin/business-profile` | `business.test.ts`, `e2e/flows/owner-business.spec.ts` |
| ADM-03 | Settings screen | 15.1 | 2 | IN PROGRESS | `/admin/settings` (booking settings; tax, zones, discounts and AI limits join with their features) | `business.test.ts`, `e2e/flows/owner-business.spec.ts` |
| SET-01 | Setting: quotation validity | 15.1 | 7 | DONE | `settings` | `src/modules/business/schema.test.ts`, `src/core/availability.test.ts` |
| SET-02 | Setting: default advance percentage | 15.1 | 7 | DONE | `settings` | `src/modules/business/schema.test.ts`, `src/core/availability.test.ts` |
| SET-03 | Setting: minimum notice | 15.1 | 6 | DONE | `settings` | `src/core/availability.test.ts`, `tests/integration/event-plans.test.ts`, `src/modules/business/schema.test.ts` |
| SET-04 | Setting: blocked dates | 15.1 | 6 | DONE | `calendarBlocks` | `src/core/availability.test.ts`, `tests/integration/event-plans.test.ts` |
| SET-05 | Setting: maximum events per day | 15.1 | 7 | DONE | `settings` | `src/modules/business/schema.test.ts`, `src/core/availability.test.ts` |
| SET-06 | Setting: tax | 15.1 | 4 | DONE | `settings.tax` | `core/pricing/engine.test.ts`, `tests/integration/pricing-config.test.ts` |
| SET-07 | Setting: UPI ID | 15.1 | 8 | DONE | `/admin/business-profile` | `tests/integration/business.test.ts`, `e2e/flows/owner-business.spec.ts` |
| SET-08 | Setting: discounts | 15.1 | 4 | DONE | `discounts` | `core/pricing/engine.test.ts`, `tests/integration/pricing-config.test.ts` |
| SET-09 | Setting: service zones | 15.1 | 4 | DONE | `serviceZones` | `core/pricing/engine.test.ts`, `tests/integration/pricing-config.test.ts` |
| SET-10 | Setting: AI limits | 15.1 | 9 | DONE | `settings.ai`, `/admin/settings` | `tests/integration/design-studio.test.ts`, `e2e/flows/design-studio.spec.ts` |
| SET-11 | Setting: notification templates | 15.1 | 2 | DONE | `/admin/notifications?view=wording` | `notifications.test.ts` |
| SET-12 | Setting: default timeline | 15.1 | 9 | DONE | `/admin/settings/timeline`, `settings.defaultTimeline` | `tests/integration/timeline.test.ts` |
| ADM-04 | Security: active sessions, two-step login, sign-in history, audit log, read-only role table | 15.1 | 2 | DONE | `/admin/security` (D-100) | `owner-security.test.ts`, `e2e/last/owner-security.spec.ts` |
| ADM-05 | Referrals (off by default; codes; reward records approved by owner; discount or payout; counted once) | 15.1 | 8 | DONE | `/admin/referrals`, `/account/referrals`, `src/modules/referrals` | `tests/integration/accounts.test.ts`, `e2e/flows/payments.spec.ts` |
| ADM-06 | Setup guide checklist: profile, rates, dishes, packages, photos, policies, UPI | 15.1 | 2, 8 | IN PROGRESS | `/admin/setup` (items light up as features land) | `tests/integration/owner-guides.test.ts` |
| ADM-07 | Global search by name, phone, booking or enquiry number | 15.1 | 7 | DONE | `/admin/search` (D-071) | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| ADM-07.T | Bengali translation gaps report | 15.1 | 4 | DONE | `/admin/settings/translations` | `tests/integration/owner-guides.test.ts` |

## §15.2 Booking workflow

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| WF-00 | One booking case per journey, created at enquiry with enquiry number and booking ID; called "enquiry" until confirmed | 15.2 | 3, 6 | DONE | `bookings` (D-011, Q-1) | `tests/integration/event-plans.test.ts` (one enquiry and one booking) |
| WF-T01 | Draft → Enquiry Submitted (customer submits) | 15.2 | 6 | DONE | `core/workflow` | `tests/integration/event-plans.test.ts`, `event.spec.ts` (double tap, one booking) |
| WF-T02 | Enquiry Submitted → Under Review (owner opens) | 15.2 | 6 | DONE | `core/workflow` | `src/core/workflow/booking.test.ts`, `tests/integration/booking-journey.test.ts`, `tests/integration/bookings.test.ts` |
| WF-T03 | Under Review → Vendor Quote Requested | 15.2 | 7 | DONE | `core/workflow` | `src/core/workflow/booking.test.ts`, `tests/integration/booking-journey.test.ts`, `tests/integration/bookings.test.ts` |
| WF-T04 | Vendor Quote Requested → Vendor Quote Received | 15.2 | 7 | DONE | `core/workflow` | `src/core/workflow/booking.test.ts`, `tests/integration/booking-journey.test.ts`, `tests/integration/bookings.test.ts` |
| WF-T05 | Under Review / Vendor Quote Received → Quotation Prepared | 15.2 | 7 | DONE | `core/workflow` | `src/core/workflow/booking.test.ts`, `tests/integration/booking-journey.test.ts`, `tests/integration/bookings.test.ts` |
| WF-T06 | Quotation Prepared → Quotation Sent | 15.2 | 7 | DONE | `core/workflow` | `src/core/workflow/booking.test.ts`, `tests/integration/booking-journey.test.ts`, `tests/integration/bookings.test.ts` |
| WF-T07 | Quotation Sent → Negotiation (customer asks for changes) | 15.2 | 7 | DONE | `core/workflow` | `src/core/workflow/booking.test.ts`, `tests/integration/booking-journey.test.ts`, `tests/integration/bookings.test.ts` |
| WF-T08 | Negotiation → Quotation Prepared (owner revises) | 15.2 | 7 | DONE | `core/workflow` | `src/core/workflow/booking.test.ts`, `tests/integration/booking-journey.test.ts`, `tests/integration/bookings.test.ts` |
| WF-T09 | Quotation Sent → Awaiting Advance (accept; snapshot created) | 15.2 | 7 | DONE | `core/workflow` | `src/core/workflow/booking.test.ts`, `tests/integration/booking-journey.test.ts`, `tests/integration/bookings.test.ts` |
| WF-T10 | Awaiting Advance → Confirmed (enough advance verified, or override with reason) | 15.2 | 7 | DONE | `core/workflow` | `src/core/workflow/booking.test.ts`, `tests/integration/booking-journey.test.ts`, `tests/integration/bookings.test.ts` |
| WF-T11 | Confirmed → Vendor Assigned (every vendor service has an accepted assignment) | 15.2 | 7 | DONE | `core/workflow` | `src/core/workflow/booking.test.ts`, `tests/integration/booking-journey.test.ts`, `tests/integration/bookings.test.ts` |
| WF-T12 | Vendor Assigned → Preparation | 15.2 | 7 | DONE | `core/workflow` | `src/core/workflow/booking.test.ts`, `tests/integration/booking-journey.test.ts`, `tests/integration/bookings.test.ts` |
| WF-T13 | Preparation → In Progress | 15.2 | 7 | DONE | `core/workflow` | `src/core/workflow/booking.test.ts`, `tests/integration/booking-journey.test.ts`, `tests/integration/bookings.test.ts` |
| WF-T14 | In Progress → Completed (owner, or owner approving vendor completion) | 15.2 | 7 | DONE | `core/workflow` | `src/core/workflow/booking.test.ts`, `tests/integration/booking-journey.test.ts`, `tests/integration/bookings.test.ts` |
| WF-T15 | Any before Completed → Cancelled (owner, or owner approving customer request) | 15.2 | 7 | DONE | `core/workflow` | `src/core/workflow/booking.test.ts`, `tests/integration/booking-journey.test.ts`, `tests/integration/bookings.test.ts` |
| WF-T16 | Cancelled → Refund Pending → Refunded (only when money is owed back) | 15.2 | 8 | DONE | `core/workflow`, `src/modules/payments/service.ts` | `src/core/workflow/booking.test.ts`, `e2e/flows/payments.spec.ts` |
| WF-01 | State machine in `core/workflow`; other moves rejected clearly; owner correction with reason | 15.2 | 7 | DONE | `core/workflow` | `src/core/workflow/booking.test.ts`, `tests/integration/booking-journey.test.ts`, `tests/integration/bookings.test.ts` |
| WF-02 | History: old, new, person, time, note; simplified customer timeline | 15.2 | 7 | DONE | `statusHistory`, `Timeline` | `src/core/workflow/booking.test.ts`, `tests/integration/booking-journey.test.ts`, `tests/integration/bookings.test.ts` |
| WF-03 | Customer rejects quotation → Negotiation or Cancelled "Quotation rejected" | 15.2 | 7 | DONE | quotation actions | `tests/integration/quotations.test.ts`, `tests/integration/quotation-packages.test.ts`, `e2e/flows/bookings.spec.ts` |
| WF-04 | Quotations expire; expired cannot be accepted; renewal requestable | 15.2 | 7 | DONE | computed on read + daily job | `tests/integration/quotations.test.ts`, `tests/integration/quotation-packages.test.ts`, `e2e/flows/bookings.spec.ts` |
| WF-05 | In-house services need no vendor | 15.2 | 7 | DONE | `services.fulfilment` | `tests/integration/vendor-panel.test.ts`, `tests/integration/booking-journey.test.ts`, `e2e/flows/bookings.spec.ts` |
| WF-06 | Immutable snapshot on acceptance; later prices never affect it; change orders add new snapshots | 15.2 | 7 | DONE | `bookingSnapshots` | `tests/integration/quotations.test.ts`, `tests/integration/quotation-packages.test.ts`, `e2e/flows/bookings.spec.ts` |
| WF-07 | Assignment status per vendor (requested … cancelled) | 15.2 | 7 | DONE | `core/workflow/assignment.ts` | `tests/integration/vendor-panel.test.ts`, `tests/integration/booking-journey.test.ts`, `e2e/flows/bookings.spec.ts` |
| WF-08 | Compare vendor quotes (rating, availability, past work), set selling price, live margin; vendor cost frozen | 15.2 | 7 | IN PROGRESS | `VendorQuoteCompare` | `tests/integration/vendor-panel.test.ts`, `tests/integration/booking-journey.test.ts`, `e2e/flows/bookings.spec.ts`; ratings come with reviews (9) |

## §15.3 Quotations

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| QT-00 | Contents: business, customer, booking ID, event, services, catering type, menu, item count, per plate, food cost, serving, decoration, photography, other, add-ons, discount, tax, advance, due, validity, terms | 15.3 | 7 | DONE | `quotationRevisions`, `/print/quotation/[id]` | `tests/integration/quotations.test.ts`, `tests/integration/quotation-packages.test.ts`, `e2e/flows/bookings.spec.ts` |
| QT-01 | Create (from enquiry, package, blank), edit, duplicate, revise, send, export, history | 15.3 | 7 | DONE | `/admin/quotations` | `tests/integration/quotations.test.ts`, `tests/integration/quotation-packages.test.ts`, `e2e/flows/bookings.spec.ts` |
| QT-02 | Lines from the engine; owner override with note, marked in owner view only | 15.3 | 7 | DONE | `QuotationEditor` | `tests/integration/quotations.test.ts`, `tests/integration/quotation-packages.test.ts`, `e2e/flows/bookings.spec.ts` |
| QT-03 | Sent revision never edited; changes create next revision | 15.3 | 7 | DONE | service | `tests/integration/quotations.test.ts`, `tests/integration/quotation-packages.test.ts`, `e2e/flows/bookings.spec.ts` |
| QT-04 | Owner sees cost and margin per line; never in customer version or print page | 15.3 | 7 | DONE | DTOs | `tests/integration/quotations.test.ts`, `tests/integration/quotation-packages.test.ts`, `e2e/flows/bookings.spec.ts` |
| QT-05 | Everything priced before sending | 15.3 | 7 | DONE | service | `tests/integration/quotations.test.ts`, `tests/integration/quotation-packages.test.ts`, `e2e/flows/bookings.spec.ts` |
| QT-06 | Customer document in customer's language, premium printed look | 15.3 | 7 | DONE | `/print/quotation/[id]` | `tests/integration/quotations.test.ts`, `tests/integration/quotation-packages.test.ts`, `e2e/flows/bookings.spec.ts` |

## §15.4 Payments

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| PAY-00 | Phase 7 minimal owner "record verified payment" form (no temporary fake) | 23 | 7 | DONE | `/admin/payments` | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| PAY-01 | Kinds advance/partial/final/due; all listed fields; optional proof image | 15.4 | 8 | DONE | `src/modules/payments` | `tests/integration/accounts.test.ts`, `e2e/flows/payments.spec.ts` |
| PAY-02 | Status awaiting/verified/rejected/void; only verified counts anywhere | 15.4 | 8 | DONE | `core/finance` | `tests/integration/bookings.test.ts`, `e2e/flows/payments.spec.ts` |
| PAY-03 | UPI: owner's ID, `upi://pay` QR, "Open UPI app" on phones, reference + screenshot form, "confirmed after we verify it" | 15.4 | 8 | DONE | `src/modules/payments/components/upi-panel.tsx`, `src/core/upi.ts` | `e2e/flows/payments.spec.ts` |
| PAY-04 | Owner enters cash/UPI, verifies or rejects, issues receipts; repeated UPI reference warning | 15.4 | 8 | DONE | `/admin/payments` | `e2e/flows/payments.spec.ts` |
| PAY-05 | Receipts only for verified payments, running number, customer's language | 15.4 | 8 | DONE | `/print/receipt/[paymentId]` | `e2e/flows/payments.spec.ts` |
| PAY-06 | Refunds: reason, method, reference; cancellation / price reduction / overpayment | 15.4 | 8 | DONE | `src/modules/payments` | `src/core/finance/*.test.ts`, `e2e/flows/payments.spec.ts` |
| PAY-07 | Vendor payments: advance, partial, final, pending due, history; never an expense | 15.4 | 8 | DONE | `src/modules/vendorPayments` | `e2e/flows/bookings.spec.ts` |
| PAY-08 | Financial records never deleted; void with reason, stays visible | 15.4 | 8 | DONE | services, no delete path | `tests/integration/bookings.test.ts`, `tests/integration/accounts.test.ts` |
| PAY-09 | Overpayment and paying a vendor more than agreed need confirmation | 15.4 | 8 | DONE | payment and vendor payment forms | `tests/integration/accounts.test.ts` |

## §16 Expenses, accounting, partnership

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| EXP-01 | Expense categories (10) | 16.1 | 8 | DONE | `/admin/expenses` | `tests/integration/money.test.ts`, `e2e/flows/owner-money.spec.ts` |
| EXP-02 | Expense fields incl. optional booking and bill photo | 16.1 | 8 | DONE | `/admin/expenses` | `tests/integration/money.test.ts`, `e2e/flows/owner-money.spec.ts` |
| EXP-03 | Date-wise and category-wise reports | 16.1 | 8 | DONE | `/admin/expenses` | `tests/integration/money.test.ts`, `e2e/flows/owner-money.spec.ts` |
| EXP-04 | Warn about double counting against recorded vendor cost on same booking | 16.1 | 8 | DONE | `src/modules/expenses` | `tests/integration/accounts.test.ts` |
| FDEF-01 | Gross price definition | 16.2 | 8 | DONE | `src/core/finance` | `src/core/finance/*.test.ts` |
| FDEF-02 | Agreed price definition | 16.2 | 8 | DONE | `src/core/finance` | `src/core/finance/*.test.ts` |
| FDEF-03 | Received = verified customer payments | 16.2 | 8 | DONE | `src/core/finance` | `src/core/finance/*.test.ts` |
| FDEF-04 | Customer outstanding (incl. cancelled bookings; negative = owed to customer) | 16.2 | 8 | DONE | `src/core/finance` | `src/core/finance/*.test.ts` |
| FDEF-05 | Vendor outstanding | 16.2 | 8 | DONE | `src/core/finance` | `src/core/finance/*.test.ts` |
| FDEF-06 | Revenue (excl. tax, minus price-reduction refunds; cancellation charge for cancelled) | 16.2 | 8 | DONE | `src/core/finance` | `src/core/finance/*.test.ts` |
| FDEF-07 | Gross margin | 16.2 | 8 | DONE | `src/core/finance` | `src/core/finance/*.test.ts` |
| FDEF-08 | Net profit | 16.2 | 8 | DONE | `src/core/finance` | `src/core/finance/*.test.ts` |
| FRULE-01 | Period: booking counted in its event-date month once completed; expenses on own date; labelled projection view | 16.2 | 8 | DONE | `src/core/finance/periods.ts` | `src/core/finance/*.test.ts`, `tests/integration/accounts.test.ts` |
| FRULE-02 | Cross-check: net profit = revenue − vendor cost − commissions payable + receivable − expenses (incl. cancelled) | 16.2 | 8 | DONE | `src/core/finance` | `src/core/finance/*.test.ts`, `tests/integration/accounts.test.ts` |
| FRULE-03 | Cash flow separate, by payment date | 16.2 | 8 | DONE | `src/core/finance`, `/admin/reports/cash-flow` | `src/core/finance/*.test.ts`, `tests/integration/accounts.test.ts` |
| FRULE-04 | Cancellation and overpayment refunds do not reduce profit | 16.2 | 8 | DONE | `src/core/finance` | `src/core/finance/*.test.ts` |
| FRULE-05 | Tax collected is not revenue | 16.2 | 8 | DONE | `src/core/finance` | `src/core/finance/*.test.ts` |
| FRULE-06 | Each definition shown in a help tip | 16.2 | 8 | DONE | `src/components/admin/figures.tsx` | `e2e/flows/payments.spec.ts` |
| FTEST-01 | Required test (₹2,00,000 gross … net profit ₹54,000, margin ₹67,000, due ₹0) | 16.2 | 8 | DONE | `src/core/finance` | `src/core/finance/*.test.ts` |
| FTEST-02 | Tax test (revenue ₹1,00,000, margin ₹30,000) | 16.2 | 8 | DONE | `src/core/finance` | `src/core/finance/*.test.ts` |
| FTEST-03 | Cancellation test (refund due ₹20,000, revenue ₹10,000) | 16.2 | 8 | DONE | `src/core/finance` | `src/core/finance/*.test.ts` |
| FIN-01 | Central financial dashboard (8 figures) | 16.3 | 8 | DONE | `/admin` money section | `tests/integration/accounts.test.ts`, `e2e/flows/payments.spec.ts` |
| FIN-02 | Reports: date-wise, monthly, booking-wise, service-wise, cash flow, P&L; date filter, CSV, print | 16.3 | 8 | DONE | `/admin/reports`, `/admin/profit-loss`, `/print/report/[report]` | `tests/integration/accounts.test.ts`, `e2e/flows/payments.spec.ts` |
| FIN-03 | Commissions: payable/receivable, party, booking, fixed or % with base, due/paid; no default rate | 16.3 | 8 | DONE | `/admin/commissions` | `src/core/finance/commissions.test.ts`, `tests/integration/accounts.test.ts`, `e2e/flows/bookings.spec.ts` |
| PTR-01 | Partners as records, no login | 16.4 | 8 | DONE | `/admin/partners` | `tests/integration/money.test.ts`, `e2e/flows/owner-money.spec.ts` |
| PTR-02 | Contributions, withdrawals, partnership expenses, distribution, settlement, history | 16.4 | 8 | DONE | `/admin/partners` | `tests/integration/money.test.ts`, `e2e/flows/owner-money.spec.ts` |
| PTR-03 | Shares follow agreement; no default %; start dates; must total 100%; old distributions keep their shares | 16.4 | 8 | DONE | `/admin/partners` | `tests/integration/money.test.ts`, `e2e/flows/owner-money.spec.ts` |
| PTR-04 | Distribution shows net profit, amount, shares; waits for confirmation; warns over undistributed profit | 16.4 | 8 | DONE | `/admin/partners` | `tests/integration/money.test.ts` |
| PTR-05 | Separate ledger: contributions not revenue, withdrawals/distributions not expenses, no vendor payments, no effect on net profit; partner-paid expense recorded once and credited | 16.4 | 8 | DONE | `/admin/partners` | `tests/integration/money.test.ts`, `e2e/flows/owner-money.spec.ts` |
| PTR-06 | Test: net profit ₹54,000, shares 60/40, distribute ₹40,000 → ₹24,000 / ₹16,000; net profit unchanged | 16.4 | 8 | DONE | `src/core/finance/partners.ts` | `src/core/finance/partners.test.ts` |

## §17 Notifications and communication

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| NTF-C01 | Customer: enquiry submitted | 17.1 | 6 | DONE | `notify()` | `tests/integration/event-plans.test.ts`, `event.spec.ts` (double tap, one booking) |
| NTF-C02 | Customer: quotation ready | 17.1 | 7 | DONE | `notify()` | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| NTF-C03 | Customer: quotation revised | 17.1 | 7 | DONE | `notify()` | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| NTF-C04 | Customer: booking confirmed | 17.1 | 7 | DONE | `notify()` | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| NTF-C05 | Customer: advance received | 17.1 | 7 | DONE | `notify()` | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| NTF-C06 | Customer: due payment reminder | 17.1 | 8 | DONE | `remindPayments` in `src/modules/bookings/daily.ts` | `tests/integration/accounts.test.ts` |
| NTF-C07 | Customer: vendor assigned | 17.1 | 7 | DONE | `notify()` | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| NTF-C08 | Customer: event progress update | 17.1 | 7, 9 | DONE | `notify()` (`eventProgress`) | `tests/integration/booking-journey.test.ts`, `tests/integration/tracker.test.ts` |
| NTF-C09 | Customer: event reminder | 17.1 | 7 | DONE | daily job | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| NTF-C10 | Customer: food tasting reminder | 17.1 | 9 | DONE | daily job, `remindTastings()` | `tests/integration/tastings.test.ts` |
| NTF-C11 | Customer: event completed | 17.1 | 7 | DONE | `notify()` | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| NTF-C12 | Customer: review request | 17.1 | 9 | DONE | daily job | `tests/integration/reviews.test.ts` |
| NTF-V01 | Vendor: new assignment | 17.1 | 7 | DONE | `notify()` | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| NTF-V02 | Vendor: assignment accepted | 17.1 | 7 | DONE | `notify()` | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| NTF-V03 | Vendor: assignment rejected | 17.1 | 7 | DONE | `notify()` | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| NTF-V04 | Vendor: booking confirmed | 17.1 | 7 | DONE | `notify()` | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| NTF-V05 | Vendor: event reminder | 17.1 | 7 | DONE | daily job | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| NTF-V06 | Vendor: payment update | 17.1 | 8 | DONE | `src/modules/vendorPayments/service.ts` | `tests/integration/accounts.test.ts` |
| NTF-O01 | Owner: new customer | 17.1 | 2 | DONE | `users/service.ts` → `notify()` | `notifications.test.ts` |
| NTF-O02 | Owner: new enquiry | 17.1 | 3, 6 | IN PROGRESS | `notify()` | written; to be checked for each kind of enquiry in Phase 10 |
| NTF-O03 | Owner: new booking | 17.1 | 7 | DONE | `notify()` | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| NTF-O04 | Owner: vendor response | 17.1 | 7 | DONE | `notify()` | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| NTF-O05 | Owner: payment received (to verify) | 17.1 | 8 | DONE | `src/modules/payments/service.ts` | `tests/integration/accounts.test.ts` |
| NTF-O06 | Owner: pending payment | 17.1 | 8 | DONE | `remindPayments` in `src/modules/bookings/daily.ts` | `tests/integration/accounts.test.ts` |
| NTF-O07 | Owner: booking cancellation | 17.1 | 7 | DONE | `notify()` | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| NTF-O08 | Owner: new review | 17.1 | 9 | DONE | `notify()` | `tests/integration/reviews.test.ts` |
| NTF-O09 | Owner: new vendor registration | 17.1 | 2 | DONE | `users/service.ts` → `notify()` | `notifications.test.ts` |
| CH-01 | In-app: stored, read/unread, links to the right page, recipient's language | 17.2 | 2 | DONE | `modules/notifications` (list, bell) | `notifications.test.ts`, `e2e/flows/accounts.spec.ts` |
| CH-02 | Email: OTP, enquiry, quotation ready/revised, confirmed, payment verified, reminders, new assignment, owner alerts; bilingual branded templates | 17.2 | 2, 6, 7, 8 | IN PROGRESS | `modules/notifications` (account, vendor and owner messages; bookings and payments with their phases) | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts`; the rest comes with Phase 6 and 8 |
| CH-03 | Email via interface; SMTP default; Resend needs domain; failure logged, resendable, never breaks the action | 17.2 | 2 | DONE | `lib/email`, `emailLog`, `/admin/notifications` (D-095) | `notifications.test.ts`, `email.test.ts` |
| CH-04 | Owner switches notification types on/off and edits wording | 17.2 | 2 | DONE | `/admin/notifications?view=wording` | `notifications.test.ts`, `e2e/flows/accounts.spec.ts` |
| WA-01 | WhatsApp click-to-chat | 17.3 | 3 | PLANNED | `lib/whatsapp.ts` | unit |
| WA-02 | Share booking information | 17.3 | 7 | DONE | booking page | `tests/integration/quotations.test.ts`, `tests/integration/quotation-packages.test.ts`, `e2e/flows/bookings.spec.ts` |
| WA-03 | Quotation sharing via secure link | 17.3 | 7 | DONE | `shareLinks` | `tests/integration/quotations.test.ts`, `tests/integration/quotation-packages.test.ts`, `e2e/flows/bookings.spec.ts` |
| WA-04 | Payment reminders | 17.3 | 8 | DONE | `/admin/bookings/[id]` | `tests/integration/accounts.test.ts`, `e2e/flows/payments.spec.ts` |
| WA-05 | "Copy message" fallback; status "Opened in WhatsApp", never "Sent"/"Delivered" | 17.3 | 3, 7 | DONE | `WhatsAppButton` | `tests/integration/quotations.test.ts`, `tests/integration/quotation-packages.test.ts`, `e2e/flows/bookings.spec.ts` |
| LIVE-01 | Poll 30 s notifications, 15 s tracker; stop when hidden; light endpoint returning only changes | 17.4 | 2, 9 | DONE | `/api/poll/*`, `components/bell.tsx`, `live-tracker.tsx` | `tests/security/access.test.ts`, `tests/integration/tracker.test.ts` |
| LIVE-02 | Daily job: reminders, expire quotations, request reviews; safe twice (unique keys); statuses computed on read | 17.4 | 7, 8, 9 | DONE | `/api/cron/daily`, `reminderKeys` | `tests/integration/booking-journey.test.ts`, `tests/integration/tastings.test.ts`, `tests/integration/reviews.test.ts` |

## §18 Gallery, reviews, documents

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| GAL-01 | Event images and videos, catering, decoration, photography samples, theme collections | 18.1 | 3 | DONE | `galleryItems` | `e2e/site/owner-website.spec.ts`, `tests/integration/website.test.ts` |
| GAL-02 | Tags: event type, services, theme, budget range, guest range, date, featured, consent, linked booking | 18.1 | 3 | DONE | `galleryItems` | `e2e/site/owner-website.spec.ts`, `tests/integration/website.test.ts` |
| GAL-03 | Admin bulk upload, bulk tagging, ordering, publish/unpublish; video upload (size limit) or YouTube link | 18.1 | 3 | DONE | `/admin/gallery` | `e2e/site/owner-website.spec.ts`, `tests/integration/website.test.ts` |
| GAL-04 | Publishing needs consent flag + real-event confirmation | 18.1 | 3 | DONE | gallery service | `e2e/site/owner-website.spec.ts`, `tests/integration/website.test.ts` |
| REV-01 | Only the customer of a completed booking, once per booking | 18.2 | 9 | DONE | `src/modules/reviews/customer-service.ts` | `tests/integration/reviews.test.ts`, `e2e/flows/bookings.spec.ts` |
| REV-02 | Owner approves, hides, features, replies; cannot edit text or rating; hiding low ratings needs a recorded reason | 18.2 | 9 | DONE | `/admin/reviews` | `tests/integration/reviews.test.ts`, `e2e/flows/bookings.spec.ts` |
| REV-03 | External testimonial with name, date, permission; "Shared with us directly"; excluded from average | 18.2 | 3 | DONE | `/admin/reviews`, `reviews.source` | `e2e/site/owner-website.spec.ts`, `tests/integration/website.test.ts` |
| REV-04 | Average shown only with ≥ 3 approved reviews | 18.2 | 3 | DONE | reviews query | `e2e/site/owner-website.spec.ts`, `tests/integration/website.test.ts` |
| DOC-01 | Quotation, receipt, menu card, invitation as HTML print pages; "Download PDF" opens print dialog with guidance | 18.3 | 7, 8, 9 | DONE | `/print/{quotation,receipt,menu-card,invitation}` | `tests/integration/quotations.test.ts`, `e2e/flows/{bookings,payments,designs}.spec.ts` |
| DOC-02 | Image export in the browser after fonts load; card PDF from that image | 18.3 | 9 | DONE | `src/modules/designs/components/picture.ts` | `e2e/flows/designs.spec.ts` (the test line of §18.3 is on the card) |
| DOC-03 | No Bengali drawn by a PDF library; conjunct test string renders correctly | 18.3 | 7, 9 | DONE | print pages, card pictures | `e2e/flows/designs.spec.ts` puts the test line on a card; its picture was looked at on 2026-12-27 |
| DOC-04 | Print pages check access like normal pages; shared tokens expire and can be revoked | 18.3 | 7 | DONE | guards, `shareLinks` | `tests/integration/quotations.test.ts`, `tests/integration/quotation-packages.test.ts`, `e2e/flows/bookings.spec.ts` |

## §19 Data, security, quality

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| ENT-01 | Businesses, Users, Partners, Customers, Vendors collections; customer may have no user | 19.1 | 1, 2, 8 | IN PROGRESS | DATA-MODEL §1–3 | model tests |
| ENT-02 | Roles fixed in code with permission map | 19.1 | 1, 2 | DONE | `core/permissions.ts` | `permissions.test.ts` |
| ENT-03 | Service Categories (subcategories via `parentId`), Services | 19.1 | 3 | DONE | DATA-MODEL §4 | `tests/integration/catalog-admin.test.ts`, `tests/integration/catalog-public.test.ts` |
| ENT-04 | Service Pricing Rules, Vendor Rate Cards, Vendor Availability | 19.1 | 4, 7 | DONE | DATA-MODEL §4, §7 | `tests/integration/vendor-panel.test.ts`, `tests/integration/booking-journey.test.ts`, `e2e/flows/bookings.spec.ts` |
| ENT-05 | Packages with services and rules embedded | 19.1 | 5 | DONE | DATA-MODEL §4 | `tests/integration/packages.test.ts` |
| ENT-06 | Menu Templates, Menu Categories, Menu Items | 19.1 | 4 | DONE | DATA-MODEL §4 | `tests/integration/catalog-admin.test.ts` |
| ENT-07 | Catering types and slabs as versioned configuration | 19.1 | 4 | DONE | `cateringConfigVersions` | `core/pricing/slabs.test.ts`, `tests/integration/pricing-config.test.ts` |
| ENT-08 | Menu and event selections embedded in event; copied into enquiry, quotation, booking | 19.1 | 5, 6, 7 | DONE | DATA-MODEL §5–6 | `tests/integration/event-plans.test.ts`, `tests/integration/quotation-packages.test.ts` |
| ENT-09 | Events, Guests, Tasks, Activity Logs, Family Collaborators | 19.1 | 6, 9 | DONE | DATA-MODEL §5 | `tests/integration/{event-plans,guests-family,timeline}.test.ts` |
| ENT-10 | Enquiries, Quotations, Quotation Revisions (own documents), Bookings | 19.1 | 3, 6, 7 | DONE | DATA-MODEL §6 | `tests/integration/event-plans.test.ts`, `tests/integration/quotations.test.ts` |
| ENT-11 | Booking Services embedded in booking | 19.1 | 6 | DONE | `bookings.services` | `tests/integration/event-plans.test.ts`, `tests/integration/bookings.test.ts` |
| ENT-12 | Payments, Vendor Assignments, Expenses, Commissions; vendor payments own collection | 19.1 | 7, 8 | IN PROGRESS | DATA-MODEL §7–8 | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts`; the rest comes with Phase 8 |
| ENT-13 | Partner ledger with entry type + distributions | 19.1 | 8 | DONE | DATA-MODEL §8 | `tests/integration/money.test.ts` |
| ENT-14 | Gallery Items, Reviews, Notifications, Referrals | 19.1 | 2, 3, 8, 9 | DONE | DATA-MODEL §9–10 | `tests/integration/{website,reviews}.test.ts` and the tests of notifications and referrals |
| ENT-15 | Also: status history, audit logs, counters, idempotency, rate limits, share links, saved designs, tastings, discounts, zones, site content, contact messages, email log | 19.1 | 1–9 | DONE | DATA-MODEL | integration tests of each module |
| ENT-16 | Common fields; TTL indexes for expiring data; small audit logs (changed fields only) | 19.1 | 1 | DONE | `base-plugin`, `core/audit.ts` | `audit.test.ts` |
| SEC-01 | Every page, action and route checks session, role and ownership on the server; not `proxy.ts` alone | 19.2 | 2, every | IN PROGRESS | `lib/auth/guards.ts`, `page-guards.ts` | `tests/security/access.test.ts` |
| SEC-02 | Guessing another record's ID returns "Not found" | 19.2 | 2, every | IN PROGRESS | guards, `/api/files/[assetId]` | `access.test.ts`, `uploads.test.ts` |
| SEC-03 | Forbidden-field tests over all customer, vendor, public responses and rendered pages | 19.2 | 2, every | IN PROGRESS | `tests/setup/forbidden.ts` (D-101) | `forbidden-fields.test.ts`, `e2e/security/forbidden.spec.ts` |
| SEC-04 | MongoDB rate limits on sign-in, OTP, registration, contact, enquiry, RSVP, uploads, AI; OTP 10 min, 5 attempts, hashed | 19.2 | 2, 3, 6, 9 | DONE | `src/lib/rate-limit.ts` (D-066) | `rate-limit.test.ts`, `sign-in.test.ts`, `tests/integration/design-studio.test.ts` |
| SEC-05 | Sign-up and reset never reveal whether an email exists | 19.2 | 2 | DONE | D-068, `modules/users/service.ts` | `sign-in.test.ts`, `registration.test.ts` |
| SEC-06 | Secure cookies, CSRF, security headers, CSP allowing Cloudinary and map | 19.2 | 2, 3 | DONE | `next.config.ts`, server actions (D-099) | `e2e/security/headers.spec.ts`, `rules.test.ts` |
| SEC-07 | Upload type and size validated when signing; private files via expiring links | 19.2 | 2 | DONE | `modules/media`, `lib/storage`, `/api/files/[assetId]` (D-096) | `uploads.test.ts`, `media.test.ts` |
| SEC-08 | Clean user text; prevent query injection; CSV formula-injection protection | 19.2 | 1, 8 | IN PROGRESS | `lib/sanitize.ts`, `lib/csv.ts` | `csv.test.ts`, `sanitize.test.ts` |
| SEC-09 | Audit log: sign-ins, price changes, status corrections, payments, voids, refunds, approvals, blocks, exports, settings | 19.2 | 1, 2, every | IN PROGRESS | `auditLogs`, `/admin/security` | `audit.test.ts`, `owner-security.test.ts` |
| SEC-10 | `pnpm owner:create` prompts in terminal, refuses a second owner; `pnpm owner:reset` | 19.2 | 2 | DONE | `scripts/owner-*.ts`; the services behind them are tested, the terminal prompts are not | `sign-in.test.ts` |
| SEC-11 | Blocked users signed out at once | 19.2 | 2 | DONE | D-067, `setCustomerBlockedByOwner()` | `sign-in.test.ts`, `people-admin.test.ts`, `e2e/flows/owner-people.spec.ts` |
| SEC-12 | Registration consent linked to privacy policy; deletion removes personal details, keeps financial records | 19.2 | 2 | DONE | register form, `deleteCustomerAccount()`, the button on `/admin/customers/[id]` | `customer-profile.test.ts`, `e2e/flows/owner-people.spec.ts` |
| BAK-01 | Archive, not delete; only unsent drafts permanently deleted | 19.3 | 1, every | IN PROGRESS | `base-plugin`, services | `archive.test.ts` |
| BAK-02 | Admin export: CSV per module + full JSON backup | 19.3 | 8 | IN PROGRESS | `/admin/backup`, `/api/export/*` | `tests/integration/backup.test.ts`; later modules add their exports |
| BAK-03 | `pnpm backup` and `pnpm restore`; restore tested into an empty DB | 19.3 | 8, 10 | IN PROGRESS | `scripts/backup.ts`, `scripts/restore.ts` | `tests/integration/backup.test.ts` (runs both scripts) |
| BAK-04 | SETUP explains Atlas snapshots if the free plan offers them | 19.3 | 10 | PLANNED | `docs/SETUP.md` | review |
| ERR-01 | Empty form | 19.4 | 1, 6, 10 | IN PROGRESS | form kit | e2e |
| ERR-02 | Invalid phone | 19.4 | 2 | DONE | `PhoneInput`, schema | `validation.test.ts`, `ui.test.tsx` |
| ERR-03 | Invalid date | 19.4 | 6 | DONE | date schema | `event-plans.test.ts`, `event.spec.ts` |
| ERR-04 | Negative quantity | 19.4 | 4 | DONE | engine + schema | `core/pricing/engine.test.ts`, `core/pricing/properties.test.ts`, `core/pricing/rules.test.ts` |
| ERR-05 | Zero quantity | 19.4 | 4 | DONE | engine + schema | `core/pricing/engine.test.ts`, `core/pricing/properties.test.ts`, `core/pricing/rules.test.ts` |
| ERR-06 | Missing price | 19.4 | 4 | DONE | engine | `core/pricing/engine.test.ts`, `core/pricing/properties.test.ts`, `core/pricing/rules.test.ts` |
| ERR-07 | Failed save | 19.4 | 5, 6 | DONE | builders | `event-plans.test.ts`, `event.spec.ts` |
| ERR-08 | Duplicate submit | 19.4 | 6 | DONE | idempotency | `tests/integration/event-plans.test.ts`, `event.spec.ts` (double tap, one booking) |
| ERR-09 | Deleted (archived) service | 19.4 | 4, 6 | IN PROGRESS | SRV-07 | `tests/integration/catalog-admin.test.ts`, `tests/integration/catalog-public.test.ts`; the notice in the event builder is written, a test of it is missing |
| ERR-10 | Unavailable vendor | 19.4 | 7 | DONE | assignments | `tests/integration/vendor-panel.test.ts`, `tests/integration/booking-journey.test.ts`, `e2e/flows/bookings.spec.ts` |
| ERR-11 | Unauthorised access | 19.4 | 2 | DONE | guards | `access.test.ts`, `e2e/flows/accounts.spec.ts` |
| ERR-12 | Lost connection | 19.4 | 5, 6 | DONE | local drafts | `event-plans.test.ts`, `event.spec.ts` |
| ERR-13 | Expired session during a long form (back to same step, data intact) | 19.4 | 6 | DONE | re-auth dialog | `event-plans.test.ts`, `event.spec.ts` |
| ERR-14 | Two people editing | 19.4 | 1, 7 | DONE | version checks | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| ERR-15 | Messages friendly, in user's language, say what to do next; keep what the user typed | 19.4 | 1, every | IN PROGRESS | `messages/*/errors.json` | review + e2e |
| LANG-01 | No hard-coded visible text in public/customer/vendor; key-parity test | 19.5 | 1 | DONE | `tests/i18n/keys.test.ts`, ESLint rule | itself |
| LANG-02 | Natural Bengali, polite আপনি, common words | 19.5 | every, 10 | PLANNED | `messages/bn` | language review (10) |
| LANG-03 | Catalogue content EN/BN fields; missing Bengali falls back to English | 19.5 | 3, 4 | PLANNED | `L10n` helper | unit |
| LANG-04 | Emails, notifications, documents follow recipient language | 19.5 | 2, 7 | DONE | `notify()`, account emails (documents in Phase 7) | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |

## §20 Test plan

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| TP-01 | Catering list (four types; 8/10/14/18 items; add/remove/replace; premium; guest change; counter, staff, utensils; change type; save, reopen, quotation) | 20 | 5, 7 | DONE | — | `tests/integration/bookings.test.ts`, `e2e/flows/bookings.spec.ts` |
| TP-02 | Packages list (Catering Base Package; 10→14 items; new slab; guest change; serving options; add/remove service; save/reopen; template unchanged) | 20 | 5 | DONE | — | `e2e/prices/prices.spec.ts` |
| TP-03 | Build My Own Event list (50/100/300/500/800 guests; multiple services; over budget; alternatives) | 20 | 6 | DONE | — | `prices.spec.ts`: 50, 100, 300, 500 and 800 guests, over budget, savings, undo |
| TP-04 | Finance list (advance … profit distribution) | 20 | 8 | DONE | — | `src/core/finance/*.test.ts`, `tests/integration/money.test.ts`, `tests/integration/accounts.test.ts` |
| TP-05 | Roles list (no internal cost for customer; vendor isolation; owner-only admin; pending/suspended vendors no access) | 20 | 2, 7 | DONE | guards; vendor assignments in Phase 7 | `tests/security/forbidden-bookings.test.ts` |
| TP-06 | Errors list (all of §19.4) | 20 | 6, 10 | PLANNED | — | `e2e/lists/errors.spec.ts` |
| J-01 | Journey 1: 800-guest wedding → vendor quotes → quotation → change → revision → accept → UPI advance → verify → assign → progress → complete → balance → review → correct profit | 20 | 7, 8, 9, 10 | IN PROGRESS | — | `tests/integration/booking-journey.test.ts`, `e2e/flows/bookings.spec.ts`; the rest comes with Phase 8 and 9 and 10 |
| J-02 | Journey 2: Catering Base Package only, in Bengali, on a 360 px phone | 20 | 6 | DONE | — | `prices.spec.ts` at 360 px in Bengali, with a priced copy of the Catering Base Package |
| J-03 | Journey 3: confirmed booking, guest change, change order, new snapshot, old intact | 20 | 8 | DONE | — | `e2e/flows/payments.spec.ts`, `tests/integration/quotations.test.ts` |
| J-04 | Journey 4: cancellation with partial refund | 20 | 8 | DONE | — | `e2e/flows/payments.spec.ts` |
| J-05 | Journey 5: owner changes a rate; existing quotation and booking unchanged; new estimate uses new rate | 20 | 7 | DONE | — | `tests/integration/booking-journey.test.ts`, `e2e/flows/bookings.spec.ts` |

## §21 Out of scope and §22 assumptions

| ID | Feature | § | Phase | Status | Where | Test |
|---|---|---|---|---|---|---|
| OOS-01 | Not built: payment gateway, WhatsApp API, SMS OTP, partner login, other business registration, marketplace, native apps, AI image generation | 21 | 10 | PLANNED | (absence confirmed in Phase 10 review) | review |
| OOS-02 | Clean interfaces so gateway, SMS and WhatsApp providers can be added later | 21 | 2, 8 | IN PROGRESS | `lib/email`, `core/notifications.ts`; payments in Phase 8 | review |
| ASM-01 | A-1 Food + Serving includes serving unless separate charging chosen | 22 | 4 | PLANNED | DECISIONS A-1 | remind at end of 4, 7, 8 |
| ASM-02 | A-2 Premium dishes add a per-plate surcharge | 22 | 4 | PLANNED | DECISIONS A-2 | remind |
| ASM-03 | A-3 Water, papad, paan masala count toward slab unless switched off | 22 | 4 | PLANNED | DECISIONS A-3 | remind |
| ASM-04 | A-4 One automatic discount at a time | 22 | 4 | PLANNED | DECISIONS A-4 | remind |
| ASM-05 | A-5 Revenue in event month after completion | 22 | 8 | DONE | DECISIONS A-5 | reminded at the end of Phase 8 |
| ASM-06 | A-6 Referral and commission rules per ADM-05 and FIN-03 | 22 | 8 | DONE | DECISIONS A-6 | reminded at the end of Phase 8 |
| ASM-07 | A-7 GST off until owner turns it on | 22 | 4 | PLANNED | DECISIONS A-7 | remind |

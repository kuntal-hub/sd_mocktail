# Architecture

One repository, one Next.js 16 application, one deployment. Four areas (public site, customer panel, vendor panel, owner panel) share one MongoDB database, one pricing engine (`src/core/pricing`), one accounting library (`src/core/finance`) and one design system.

Read with: `docs/DATA-MODEL.md` (collections), `docs/DESIGN-SYSTEM.md` (UI), `docs/DECISIONS.md` (D-numbers cited below).

---

## 1. Request lifecycle in one picture

```text
Browser
  │  RSC page request ─────────────┐        Server action / route handler
  │                                ▼                     │
  │                     src/proxy.ts (locale, CSP nonce   │
  │                     on panels, cheap session presence │
  │                     redirect; never the only check)   │
  │                                ▼                     ▼
  │                 page.tsx / layout.tsx        actions.ts / route.ts
  │                    │  guard (session, role,     │  1 guard (session, role, ownership)
  │                    │  ownership) in lib/auth    │  2 Zod parse (modules/*/schema.ts)
  │                    ▼                            │  3 service call (modules/*/service.ts)
  │              modules/*/queries.ts (lean,        │     └─ transaction, version check,
  │              scoped by businessId + owner)      │        idempotency, audit, outbox
  │                    ▼                            │  4 DTO (modules/*/dto.ts) → Result<T>
  │              modules/*/dto.ts (role-shaped)     │  5 updateTag / revalidateTag
  │                    ▼                            ▼
  └──────────── HTML + RSC payload ◄──────── Result<T> (never a raw document)
```

`core/` (pricing, finance, workflow, money, dates, ids, errors, permissions) is pure and is called from services, queries and (for pricing previews only) client components.

---

## 2. Folder structure

Refines requirements §4.1 and keeps its layer boundaries.

```text
/
├─ requirements.md  CLAUDE.md  README.md  .env.example  Dockerfile  .dockerignore
├─ next.config.ts  tsconfig.json  eslint.config.mjs  vitest.config.ts  playwright.config.ts
├─ vercel.json                     daily cron caller only (one of several possible callers)
├─ .claude/skills/                 phase skill + installed GSAP, Three.js, frontend-design skills
├─ assets/                         raw photos from the user (git-ignored except README and .gitkeep)
├─ docs/                           context files (§0.2) + phases/phase-N.md
├─ messages/
│  ├─ en/ common.json site.json auth.json account.json vendor.json builder.json
│  │      print.json email.json errors.json validation.json
│  └─ bn/ (same files, same keys)
├─ scripts/                        owner-create.ts owner-reset.ts seed.ts import-assets.ts
│                                  backup.ts restore.ts check-production.ts check-coverage.mjs
│                                  check-bundles.mjs
├─ public/                         fonts (if not next/font), brand/, models/, illustrations/
├─ tests/                          integration/, security/, i18n/, setup/ (memory replica set)
├─ e2e/                            Playwright: smoke/, journeys/, security/, a11y/, visual/
└─ src/
   ├─ proxy.ts                     next-intl locale routing + panel CSP nonce + presence redirects
   ├─ app/
   │  ├─ [locale]/
   │  │  ├─ (site)/                public website (marketing layout: header, footer, WhatsApp)
   │  │  ├─ (builder)/build/...    wizard, menu builder, package customiser (focused layout) D-040
   │  │  ├─ (auth)/                login, register, vendor-login, vendor-register, forgot-password
   │  │  ├─ account/               customer panel (panel layout, guard: customer)
   │  │  ├─ vendor/                vendor panel (guard: vendor; pending → waiting screen)
   │  │  ├─ r/[token]/             public shared links: RSVP, shared menu/quotation/plan/design
   │  │  ├─ invite/[token]/        family collaboration invite
   │  │  └─ dev/components/        component gallery (404 in production) D-045
   │  ├─ admin/                    owner panel (English only; guard: owner + 2FA if enabled)
   │  ├─ print/                    quotation, receipt, menu card, invitation, report
   │  └─ api/                      auth, uploads, files, poll, cron, export, health
   ├─ modules/<name>/              model.ts schema.ts service.ts queries.ts dto.ts actions.ts components/
   ├─ core/
   │  ├─ pricing/                  pure engine (no I/O). cost.ts is server-only
   │  ├─ finance/                  pure accounting definitions (§16.2)
   │  ├─ workflow/                 booking + assignment state machines
   │  └─ money.ts dates.ts ids.ts permissions.ts audit.ts errors.ts result.ts
   ├─ components/
   │  ├─ ui/                       restyled shadcn primitives
   │  ├─ motion/                   GSAP helpers, reduced-motion, counters, page transition
   │  ├─ three/                    hero scene only (lazy, public only)
   │  └─ brand/                    logo, alpona ornaments, illustrations, icons
   ├─ lib/
   │  ├─ env.ts                    Zod-validated environment (§3.5, D-008)
   │  ├─ db/                       mongoose connection cache, transaction helper, base plugin, scoped()
   │  ├─ auth/                     Better Auth server + client, guards, session helpers
   │  ├─ email/                    EmailProvider interface: console | smtp | resend
   │  ├─ storage/                  StorageProvider interface: local | cloudinary
   │  ├─ ai/                       AiProvider interface: none | gemini
   │  ├─ rate-limit.ts  idempotency.ts  csv.ts  sanitize.ts  whatsapp.ts  upi.ts
   │  └─ i18n/                     next-intl routing, request config, formatters
   ├─ config/limits.ts             free-service limits and app limits in one place (§3.3)
   └─ store/                       Redux slices: menuBuilder, eventWizard, packageCustomiser, quotationBuilder
```

### Modules (`src/modules/<name>`)

| Module | Owns collections | First phase |
|---|---|---|
| `business` | businesses, settings, siteContent, calendarBlocks | 1B (business), 2, 3 |
| `system` | counters, idempotencyKeys, rateLimits, auditLogs, reminderKeys | 1B |
| `media` | mediaAssets | 2 |
| `users` | users (Better Auth), session helpers, account deletion | 2 |
| `customers` | customers | 2 |
| `vendors` | vendors, vendorRateCards, vendorAvailability, vendorPortfolioItems | 2, 7 |
| `notifications` | notifications, notificationTemplates, emailLog | 2 |
| `catalog` | serviceCategories, services, servicePricingRules, eventTypes | 3, 4 |
| `content` | siteContent views, contactMessages | 3 |
| `gallery` | galleryItems | 3 |
| `themes` | themes | 3 |
| `food` | menuCategories, menuItems | 4 |
| `menus` | menuTemplates, savedMenus | 4, 5 |
| `catering` | cateringConfigVersions | 4 |
| `pricing` | discounts, serviceZones, public/cost config builders, tax settings view | 4 |
| `packages` | packages | 5 |
| `shares` | shareLinks | 5 |
| `events` | events, eventGuests, eventTasks, eventActivityLogs, familyCollaborators, eventComments | 6, 9 |
| `enquiries` | enquiries | 3 (quick quote), 6 |
| `bookings` | bookings, statusHistory, bookingSnapshots, changeRequests | 6, 7 |
| `quotations` | quotations, quotationRevisions | 7 |
| `assignments` | vendorAssignments, trackerUpdates | 7, 9 |
| `payments` | payments (customer payments and refunds) | 7 (record verified), 8 |
| `vendorPayments` | vendorPayments | 8 |
| `expenses` | expenses | 8 |
| `commissions` | commissions | 8 |
| `partnership` | partners, partnerShareAgreements, partnerLedger, profitDistributions | 8 |
| `referrals` | referrals | 8 |
| `reports` | read-only aggregations over the above (no collections) | 8 |
| `reviews` | reviews | 3 (external), 9 |
| `designs` | savedDesigns | 9 |
| `ai` | (uses rateLimits for quotas) | 9 |
| `tastings` | tastingRequests | 9 |
| `backup` | (exports, backup, restore) | 8, 10 |

---

## 3. Layers and rules

| Layer | May import | Must not import | Enforced by |
|---|---|---|---|
| `core/*` | other `core/*`, `zod` | mongoose, mongodb, `lib/*`, `modules/*`, react, next, fetch | ESLint `no-restricted-imports` zone + unit tests |
| `modules/*/model.ts` | mongoose, `lib/db` | other modules' services | review |
| `modules/*/service.ts` | own model, other modules' **services or queries**, `core`, `lib` | react, next/navigation | ESLint zone |
| `modules/*/queries.ts` | models (read only), `core`, `lib/db` | write operations (`save`, `update*`, `insert*`, `delete*`) | ESLint `no-restricted-syntax` for write calls outside service.ts |
| `modules/*/dto.ts` | types, `core/money` | models (works on plain objects) | review + forbidden-field tests |
| `modules/*/actions.ts`, `app/api/**/route.ts` | guards, schema, service, dto | models directly | ESLint zone |
| `app/**` pages | queries, dto, components | models, services that write | ESLint zone |
| `components/three/*` | three, R3F, drei | — | `scripts/check-bundles.mjs`: Three.js absent from account, vendor, admin and print chunks |

Rules (requirements §4.2):

1. Only `modules/*/service.ts` writes to the database.
2. Every action/handler: (1) check session, role and ownership; (2) Zod-validate; (3) call a service; (4) return a DTO inside `Result<T>` (D-050).
3. **Every response passes through a DTO built by allow-listing fields** (no object spread of documents). Customer, vendor and public DTOs are separate TypeScript types with no cost, vendor rate, margin, profit, commission or partner fields.
4. Any change to more than one collection runs inside `withTransaction()` (`lib/db/transaction.ts`).
5. All queries go through `scoped(Model, ctx)`, which adds `businessId` (and `isDemo: false` in production).
6. Archive, never delete (`archivedAt`). Only unsent drafts may be hard-deleted. Financial records are voided, never edited after verification.
7. Edits carry `version`; services update with `{ _id, version }` and return `CONFLICT` if nothing matched (IMP-15). Submissions and payments carry an idempotency key (`lib/idempotency.ts`).
8. Dates are stored in UTC and shown in `Asia/Kolkata`; event dates follow D-015.
9. Money is integer paise (`core/money.ts`, D-014); formatting uses `en-IN` grouping and Western digits in both languages.

---

## 4. Route map

Phase = the phase that first makes the route reachable. Unfinished routes are not linked (§23).

### 4.1 Public website: `/[locale]/...` (locale = `en` | `bn`), route group `(site)`

| Route | Purpose | Spec | Phase |
|---|---|---|---|
| `/` | Landing page (§5.5 sections) | PUB-01 | 3 |
| `/about` | Story, values, Our Team preview | PUB-02 | 3 |
| `/services` | 12 categories, filter, search | PUB-03 | 3 |
| `/services/[category]` | Category listing | PUB-03 | 3 |
| `/services/[category]/[service]` | Service detail | PUB-04 | 3 (pricing 4, packages 5) |
| `/catering` | Four catering types compared, sample menu, links | PUB-05 | 3 (types and sample menu 5) |
| `/packages` | Filter by event type, category, guests, price | PUB-06 | 5 |
| `/packages/[slug]` | Package detail, "Customise" | PUB-06 | 5 |
| `/gallery` | Filterable gallery | PUB-08 | 3 |
| `/gallery/[itemId]` | Item page; intercepted as a lightbox from `/gallery` | PUB-08 | 3 |
| `/themes`, `/themes/[slug]` | Theme & Inspiration collections | PUB-09 | 3 |
| `/reviews` | Approved reviews, external testimonials | PUB-10 | 3 |
| `/contact` | Form, phone, email, address, map, hours, WhatsApp | PUB-11 | 3 |
| `/team`, `/service-areas`, `/faq` | Owner-managed; hidden from navigation when empty | PUB-12 | 3 |
| `/terms`, `/privacy`, `/cancellation-refund` | Policies (draft text until the owner reviews it) | PUB-13 | 3 |
| `/quote` | Quick quote (also opened as a dialog from the header) | PUB-14 | 3 |
| `/compare` | Compare services and vendors | §14.10 | 9 |
| `sitemap.xml`, `robots.txt`, `opengraph-image` | Search engines | PUB-19 | 3 |

### 4.2 Builders: `/[locale]/build/...`, route group `(builder)`, no account needed (D-040)

| Route | Purpose | Spec | Phase |
|---|---|---|---|
| `/build/menu` and `/build/menu/[menuId]` | Customer menu builder (local draft or saved menu) | §8.4 | 5 |
| `/build/catering` | Independent catering booking draft (type, menu, guests, components) | §9, PKG-02 | 5 |
| `/build/package/[slug]` and `/build/package/draft/[eventId]` | Package customiser (customer's own copy) | §9.6, §10 | 5 |
| `/build/event` and `/build/event/[eventId]?step=` | Ten-step event wizard | §11 | 6 |
| `/build/service/[service]` | Single-service booking | BME-07 | 6 |
| `/build/submitted/[enquiryNumber]` | Enquiry confirmation page | BME-06 | 6 |

### 4.3 Auth: `/[locale]/...`, route group `(auth)` (D-042)

`/login`, `/vendor-login`, `/register`, `/vendor-register`, `/forgot-password`, `/verify-email`, `/invite/[token]` (Phase 2, invite in 9).

### 4.4 Customer panel: `/[locale]/account/...` (guard: role `customer`, not blocked)

| Route | Nav item | Spec | Phase |
|---|---|---|---|
| `/account` | Dashboard (start screen for new customers) | CUS-04 | 6 (shell 2) |
| `/account/services` | All Services (shared components) | D-041 | 6 |
| `/account/packages` | Packages | D-041 | 6 |
| `/account/events` | Build My Own Event: saved plans; opens `/build/event` | CUS-11 | 6 |
| `/account/budget`, `/account/budget/[eventId]` | Budget Planner + optimizer | CUS-05, §14.2 | 6 |
| `/account/menus` | Menu Builder: saved menus; opens `/build/menu` | MB-06 | 5 |
| `/account/gallery` | Gallery | D-041 | 6 |
| `/account/bookings` | My Bookings (history, upcoming) | CUS-06 | 6 |
| `/account/bookings/[id]` | Booking: timeline, services, menu, documents, WhatsApp | CUS-06, CUS-13 | 6 (timeline 7) |
| `/account/bookings/[id]/quotation/[revisionId]` | Quotation view, revisions with differences, accept, reject, request changes | CUS-07 | 7 |
| `/account/bookings/[id]/payments` | Payments, UPI, "I have paid", receipts | CUS-08 | 8 |
| `/account/bookings/[id]/cancel` | Cancellation request and status | CUS-09 | 7 (refund status 8) |
| `/account/bookings/[id]/review` | Review after completion | CUS-10 | 9 |
| `/account/bookings/[id]/tracker` | Event-day live tracker | §14.12 | 9 |
| `/account/events/[id]/guests` | Guest management and RSVP | §14.6 | 9 |
| `/account/events/[id]/timeline` | Planning timeline tasks | §14.7 | 9 |
| `/account/events/[id]/family` | Family collaboration | §14.11 | 9 |
| `/account/saved` | Saved items: events, packages, menus, designs, invitations | CUS-11 | 6 (designs 9) |
| `/account/design-studio` | AI Event Design Studio / Manual Theme Planner | §14.1 | 9 |
| `/account/designs/menu-cards/[id]` | Digital Menu Designer | §14.3 | 9 |
| `/account/designs/invitations/[id]` | Invitation Maker | §14.4 | 9 |
| `/account/tastings` | Food tasting requests | §14.9 | 9 |
| `/account/referrals` | Referral code (only when enabled) | ADM-05 | 8 |
| `/account/notifications` | Notifications | §17.2 | 2 |
| `/account/profile` | My Account: profile, addresses, language, notification choices, password, devices, deletion | CUS-03 | 2 |

Mobile bottom navigation (5): Home, Plan (sheet: Build event, Menu, Budget, Packages, Services), Bookings, Notifications, More.

### 4.5 Vendor panel: `/[locale]/vendor/...` (guard: role `vendor`; `pending`/`rejected`/`suspended` see only the status screen)

| Route | Purpose | Spec | Phase |
|---|---|---|---|
| `/vendor` | Dashboard, or the awaiting-approval / rejected / suspended screen | VEN-03, ACC-02 | 2 (status screen), 7 |
| `/vendor/assignments`, `/vendor/assignments/[id]` | Accept/reject, quote, revise, details, progress, completion photos | VEN-07–09 | 7 |
| `/vendor/calendar` | Availability calendar | VEN-05 | 7 |
| `/vendor/services` | My Services and My Rate Card (changes need approval) | VEN-04 | 7 |
| `/vendor/areas`, `/vendor/portfolio` | Service areas; portfolio upload | VEN-06 | 7 |
| `/vendor/payments` | Payment status and history | VEN-10 | 8 |
| `/vendor/feedback` | Customer feedback, performance history | VEN-10 | 7 (feedback 9) |
| `/vendor/documents` | Private documents | VEN-02 | 2 |
| `/vendor/notifications`, `/vendor/profile` | Notifications, account settings | VEN-11 | 2 |

Mobile bottom navigation (5): Home, Assignments, Calendar, Payments, More.

### 4.6 Owner panel: `/admin/...` (English; guard: role `owner`, second factor if enabled; `noindex`)

| Group | Item (all 30 from §15.1) | Route | Phase |
|---|---|---|---|
| Overview | Dashboard | `/admin` | 2 shell, 8 figures |
| Sales | Enquiries | `/admin/enquiries`, `/admin/enquiries/[id]` | 3 (quick quotes), 6 |
| | Quotations | `/admin/quotations`, `/admin/quotations/[id]` (builder, revisions) | 7 |
| | Bookings | `/admin/bookings`, `/admin/bookings/[id]` (+ tastings tab) | 7 |
| | Vendor Assignments | `/admin/assignments` | 7 |
| | Customers | `/admin/customers`, `/admin/customers/[id]` | 2 |
| Catalogue | Services | `/admin/services`, `/admin/services/[id]` | 3, 4 |
| | Service Categories | `/admin/service-categories` | 3 |
| | Packages | `/admin/packages` | 5 |
| | Package Builder | `/admin/packages/[id]/builder` | 5 |
| | Menu Builder | `/admin/menus`, `/admin/menus/[id]` | 4 |
| Pricing (D-043) | Pricing Management | `/admin/pricing` (rules, discounts, zones, tax, versions) | 4 |
| | Catering Management | `/admin/catering` (types, components, `/admin/catering/dishes`, dish categories) | 4 |
| | Catering Pricing Manager | `/admin/catering/pricing` (slabs, grid, test calculator) | 4 |
| Vendors | Vendors | `/admin/vendors`, `/admin/vendors/[id]` | 2 |
| | Featured Vendors | `/admin/vendors/featured` | 9 |
| | Commissions & Vendor Costs | `/admin/commissions` | 8 |
| Money | Payments | `/admin/payments` | 7 (record verified), 8 |
| | Expenses | `/admin/expenses` | 8 |
| | Partnership Financial Reports | `/admin/partners` | 8 |
| | Profit & Loss | `/admin/profit-loss` | 8 |
| | Reports | `/admin/reports` | 8 |
| Marketing | Gallery | `/admin/gallery` | 3 |
| | Reviews | `/admin/reviews` | 3 (testimonials), 9 |
| | Referrals | `/admin/referrals` | 8 |
| | Notifications | `/admin/notifications` (inbox + templates) | 2 |
| System | Settings | `/admin/settings` (+ `/admin/settings/translations` gap report) | 2 |
| | Business Profile | `/admin/business-profile` (+ logo, content, team, FAQ, policies) | 2, 3 |
| | Security & Permissions | `/admin/security` | 2 |
| | Backup & Export | `/admin/backup` | 8 (restore test 10) |

Also: `/admin/sign-in`, `/admin/two-factor` (2), `/admin/setup` setup guide (2, items light up as features land), `/admin/search` global search (7), `/admin/brand-preview` (1C, owner-only from 2).

Mobile bottom navigation (5): Dashboard, Enquiries, Bookings, Payments, More (sheet with all eight groups).

### 4.7 Print and shared links

| Route | Access | Phase |
|---|---|---|
| `/print/quotation/[revisionId]` | owner; customer who owns it; or `?t=` share token | 7 |
| `/print/receipt/[paymentId]` | owner; customer who owns it (verified payments only) | 8 |
| `/print/menu-card/[designId]`, `/print/invitation/[designId]` | owner of the design, collaborators, or share token | 9 |
| `/print/report/[report]` | owner | 8 |
| `/[locale]/r/[token]` | token holder: shared menu (5), quotation (7), event plan (9), design (9), RSVP (9) | 5+ |

### 4.8 API route handlers (`/api/...`, Node runtime)

| Route | Method | Purpose | Phase |
|---|---|---|---|
| `/api/auth/[...all]` | * | Better Auth | 2 |
| `/api/uploads/sign` | POST | Signed direct-to-Cloudinary upload params (type, size checked) | 2 |
| `/api/files/[assetId]` | GET | Permission check, then 302 to an expiring private link | 2 |
| `/api/dev-storage/[...key]` | GET | Serves `local` storage files (404 when `APP_ENV=production`) | 1B |
| `/api/poll/notifications` | GET | `?since=`; unread count + new items | 2 |
| `/api/poll/tracker/[bookingId]` | GET | `?since=`; tracker updates | 9 |
| `/api/share/[token]/opened` | POST | Records a real open (D-048) | 5 |
| `/api/cron/daily` | POST | Daily job, `Authorization: Bearer CRON_SECRET` | 7 |
| `/api/export/[module]` | GET | CSV export (formula-injection safe) | 8 |
| `/api/export/backup` | GET | Full JSON backup (owner) | 8 |
| `/api/health` | GET | Liveness + DB ping (no secrets) | 1B |

Most mutations are server actions in `modules/*/actions.ts`, not route handlers.

---

## 5. Authentication, roles and permissions

- **Better Auth** (`lib/auth/server.ts`) with the MongoDB adapter on the **same** `MongoClient` as Mongoose (`mongoose.connection.getClient()`), `emailAndPassword`, `emailOTP` (sign-in, email verification, forget-password; 10-minute expiry, 5 attempts, hashed storage) and `twoFactor` (TOTP + backup codes, owner only in the UI).
- **Roles** are fixed in code (`core/permissions.ts`): `customer`, `vendor`, `owner`. `role` is a Better Auth additional field with `input: false`; only scripts and services set it. A partial unique index allows one owner per business.
- **Guards** (`lib/auth/guards.ts`): `requireOwner()`, `requireCustomer()`, `requireVendor({ approved: true })`, `requireEventAccess(eventId, "view" | "comment" | "edit" | "owner")`, `requireBookingAccess(bookingId, role)`, `requireAssignmentAccess(assignmentId)`. Each returns a context `{ userId, role, businessId, customerId?, vendorId? }` or throws `NOT_FOUND` (SEC-02: guessing someone else's ID looks like a missing record, never "forbidden").
- **`proxy.ts`** only routes locales, sets the panel CSP nonce and redirects visitors with no session cookie away from panels. It is **never** the protection (SEC-01).
- **Vendors**: `pending`, `rejected` (with reason) and `suspended` vendors reach only `/vendor` (status screen), profile and documents. Approved vendors get the full panel.
- **Family collaborators** (§14.11): `view` < `comment` < `edit`. Only the event owner submits, accepts quotations, cancels or sees payments, unless the owner shares the budget (`events.sharedBudget`), which unlocks budget viewing only.
- **Owner**: `pnpm owner:create` (refuses a second owner) and `pnpm owner:reset`. Optional TOTP two-step login with recovery codes (IMP-13).
- **Blocking**: sets `blockedAt` and deletes all sessions immediately (D-067).
- A read-only "what each role can do" table on `/admin/security` is generated from `core/permissions.ts`.

---

## 6. Main data flows

### 6.1 Pricing (the most important flow)

```text
Owner edits rates ──► catering/pricing services ──► new cateringConfigVersion or pricingRevision++
                                                    ──► audit log ──► updateTag("pricing")

Browser (builder) ──► getPublicPricingConfig()  (cached; selling prices only; no cost fields)
      │                    └─ includes configVersion "C12.P340"
      ├─► core/pricing.price(config, selection) ──► instant preview (PRICED | PARTIAL | ON_REQUEST)
      └─► save/submit action ──► server loads FULL config ──► core/pricing.price(...) again
                                   ├─ server result is stored and returned
                                   ├─ core/pricing/cost.ts (server-only) adds owner-only costs
                                   └─ if total differs from client total ► Result has priceChanged: true
                                      ► UI shows "The price was updated" with the new breakdown
```

- One engine for independent catering, the Catering Base Package, package customisation, the event wizard and owner quotations. No price arithmetic anywhere else (CLAUDE.md rule).
- Missing price → `null`, never 0. Engine status: `PRICED`, `PARTIAL` (known lines summed, unknown listed), `ON_REQUEST` (main rate missing: no total).
- Packages: `final = basePrice + [engine(customised) − engine(base)] + ...` with step attribution in the order menu → premium → catering type → guests → services (D-032, D-033).

### 6.2 Builder drafts, autosave and guest drafts

1. Redux slice holds the draft and mirrors it to `localStorage` (`sd:draft:<kind>:v1`) on every change.
2. Signed in: a debounced action saves `{ draft, clientRev }`; "Saved" appears only when the server echoes `clientRev` (D-049). Offline or failed saves keep the local copy and show "Not saved yet: we'll retry".
3. Guest: everything stays local. Saving to the cloud, sharing or submitting sends the visitor to sign-in or registration with `next=` back to the same step; after authentication the client calls `claimDraft()`, which creates the server copy.
4. Expired session mid-form: the action returns `UNAUTHENTICATED`; the client keeps the local draft and re-authenticates in a dialog without leaving the step (§19.4).

### 6.3 Enquiry submission (BME-06, PUB-14)

```text
Client ──(idempotency key)──► submitEnquiry action
  guard (customer, or guest for quick quote) ► Zod ► availability check (BME-05, D-074)
  ► withTransaction:
      counters: SD-ENQ (and SD-BK per Q-1 default)
      enquiries: frozen copy of request + server price breakdown (public shape)
      bookings: case at ENQUIRY_SUBMITTED; services embedded
      statusHistory: Draft → Enquiry Submitted
      events.status = submitted (if from a plan)
      notifications (owner: new enquiry; customer: enquiry submitted)
      emailLog rows (queued)
  ► commit ► after(): send queued emails ► Result { enquiryNumber, bookingId }
Duplicate key ► returns the first result (a double tap creates one enquiry).
```

### 6.4 Quotation → acceptance → snapshot → change order

1. Owner creates a quotation from the case: lines start from the engine (QT-02). Overrides carry a note visible only to the owner. Cost and margin per line are shown to the owner only (QT-04).
2. Sending (QT-05: every line priced) freezes the revision (`status: sent`, never edited, QT-03); the case goes Quotation Prepared → Quotation Sent; the customer is notified in their language.
3. The customer accepts (if not expired, WF-04) → transaction: revision `accepted`, `bookingSnapshots` seq 1 (immutable: breakdown, menu, rates, terms, config version, owner-only costs), case → Awaiting Advance.
4. Change order (IMP-07): `changeRequests` → owner revision of kind `change_order` → customer accepts → snapshot seq n+1; earlier snapshots untouched; `bookings.agreedPricePaise` updated from the newest snapshot.

### 6.5 Payments (Phase 8; minimal owner "record verified payment" in Phase 7)

`I have paid` (UPI ref + screenshot) → `payments` row `awaiting_verification` (idempotency key; repeated UPI reference warning) → owner verifies → `verified` + receipt number `SD-RC-...` + notification + email. Only verified payments count anywhere (PAY-02). Voids keep the row with a reason (PAY-08). All totals come from `core/finance`.

### 6.6 Vendor assignment

Owner requests quotes from one or more vendors (case → Vendor Quote Requested) → vendors accept/reject and quote (`quotes[]`) → owner compares side by side (rating, availability, past work), sets the selling price, sees margin live → approval freezes `agreedCostPaise` (WF-08) → availability dates marked automatically → progress and tracker updates → completion approved by the owner.

### 6.7 Uploads

```text
Client ─► POST /api/uploads/sign {purpose, type, size} ─► guard + type/size check (SEC-07)
       ◄─ signed params (folder by purpose; private for documents/proofs)
Client ─► Cloudinary (direct; never through our 4.5 MB function body limit)
Client ─► confirmUpload action ─► mediaAssets row (visibility, owner, hash) ─► attach to record
Private read ─► /api/files/[assetId] ─► guard ─► 302 to an expiring signed URL
Local provider (dev) ─► same interface, files in a git-ignored folder, served by /api/dev-storage
```

### 6.8 Notifications, email and polling

- Services call `notify(recipient, type, params, link)` inside their transaction → `notifications` row (+ `emailLog` row if the type's email channel is on). Text is rendered from templates in the recipient's language at read or send time.
- Email is sent after commit (D-065). A failed email never fails the action; the owner can resend from `/admin/notifications`.
- Clients poll `/api/poll/notifications?since=` every 30 s and `/api/poll/tracker/[id]` every 15 s, pausing while `document.hidden` (§17.4).

### 6.9 Daily job (`POST /api/cron/daily`, once a day)

Expire quotations; send due-payment, event and tasting reminders; request reviews after completion; retry failed emails; clean expired share links. Each send writes a unique `reminderKeys` key first, so running twice sends nothing twice. Overdue and expired states are **also computed on read**, so a missed run never shows a wrong status.

### 6.10 Asset import (`pnpm assets:import`)

Walk `assets/` → category from folder → hash file (skip known hashes) → HEIC handling (D-064) → `sharp` rotate + strip metadata (GPS) → AVIF/WebP sizes + blur → upload via storage interface → `mediaAssets` + `galleryItems` (`unpublished`, category linked, `info.json` applied) → report added/skipped/failed.

---

## 7. Caching

| Data | Strategy |
|---|---|
| Public catalogue, packages, themes, gallery, reviews, site content, business profile | `"use cache"` functions with `cacheLife("days")` and tags: `business`, `site`, `catalog`, `catalog:<serviceId>`, `menus`, `packages`, `themes`, `gallery`, `reviews`, `zones`. Owner mutations call `updateTag()` (read-your-writes) |
| Public pricing config (selling prices) | Cached with tag `pricing`; includes `configVersion` so clients can detect staleness |
| Panel pages (customer, vendor, owner) | Dynamic; personal data is never cached across users |
| Polling endpoints | `Cache-Control: no-store` |
| Images | Cloudinary CDN with `f_auto,q_auto` and pre-sized variants (D-063) |
| Static assets, fonts | Immutable, content-hashed by Next |
| Client state | Redux only in builders; everything else is server-rendered plus small client islands |

The exact Next 16.5 API names are confirmed against the installed docs in Phase 1B (D-060).

---

## 8. Error handling

| Kind | Handling |
|---|---|
| Expected errors (`core/errors.ts`) | `AppError` with a code: `VALIDATION`, `NOT_FOUND`, `UNAUTHENTICATED`, `RATE_LIMITED`, `CONFLICT` (version), `ILLEGAL_TRANSITION`, `PRICE_CHANGED`, `PRICE_MISSING`, `UNAVAILABLE`, `QUOTA_EXCEEDED`, `DUPLICATE`. Actions return them as `Result` errors with a translation key and field errors |
| Validation | One Zod schema per input, used by React Hook Form on the client and the action on the server; error messages come from `messages/*/validation.json` |
| Forms | Never clear what the user typed on error. Errors say what happened and what to do next, in the user's language |
| Unexpected errors | Logged server-side with a request ID (no personal data); the user sees a translated generic message with the request ID; `error.tsx` per area (site, builder, account, vendor, admin, print) and `not-found.tsx` per area |
| Concurrency | `CONFLICT` shows "Someone else changed this. Reload to see their changes" and keeps the user's edits visible for copying |
| Duplicate submit | Idempotency keys return the first result |
| Lost connection | Builders keep local drafts; other forms keep their values and show a retry banner |
| Expired session | Re-auth dialog; the draft and step are kept |
| Missing price | Never an error: "Price on Request" |

---

## 9. Languages

- next-intl 4: `locales: ["en", "bn"]`, `defaultLocale: "en"`, `localePrefix: "always"`, `NEXT_LOCALE` cookie. The switcher keeps the same path. The first-visit prompt "বাংলায় দেখুন" is dismissible and remembered. Signed-in users' `locale` is saved on the user and applied at sign-in (PUB-21).
- Messages are split per area (folder tree in §2); a Vitest test fails if `en` and `bn` files differ in keys.
- Catalogue content has `{ en, bn? }` fields; Bengali falls back to English.
- Money, dates and IDs use Western digits in both languages (`en-IN` grouping; `bn-IN-u-nu-latn` for Bengali dates).
- Bengali is never split into characters for animation (word or line only), and never drawn with a PDF library (print pages are HTML).
- Emails, notifications and documents use the **recipient's** language.

---

## 10. Security summary

Detail lives in requirements §19.2. Implementation points:

- Headers: HSTS, `X-Content-Type-Options`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `frame-ancestors 'none'`. CSP per D-061, allowing `res.cloudinary.com`, `api.cloudinary.com` and the Google Maps embed (`www.google.com/maps`).
- CSRF: server actions use Next's origin check; route handlers that mutate check `Origin` against `APP_URL`; Better Auth `trustedOrigins`.
- Rate limits (D-066) on sign-in, OTP, registration, contact, enquiry, RSVP, uploads and AI.
- CSV exports prefix cells starting with `=`, `+`, `-`, `@`, tab or CR with `'` (`lib/csv.ts`).
- User text is length-limited and stripped of HTML (`lib/sanitize.ts`); query inputs are typed by Zod, so no `$`-operator injection; Mongoose `strictQuery: "throw"` rejects unknown filter paths (D-078; `sanitizeFilter` is not used).
- Forbidden-field tests (SEC-03) collect every customer, vendor and public DTO and rendered page in tests and fail on keys such as `internalCost`, `vendorRate`, `cost`, `margin`, `profit`, `commission`, `partner`, or on sentinel test values (for example a cost of `₹1,234.56` seeded only in tests).

---

## 11. Testing strategy

| Layer | Tool | Where | Notes |
|---|---|---|---|
| Pure core | Vitest | `src/core/**/*.test.ts` | Pricing cases 1–13, property tests (`fast-check`), finance examples, state machine |
| Services | Vitest + `mongodb-memory-server` replica set | `tests/integration/**` | Transactions, counters, idempotency, ownership |
| Security | Vitest | `tests/security/**` | Forbidden fields, cross-role and cross-owner access |
| Languages | Vitest | `tests/i18n/**` | Key parity, no hard-coded text in public/customer/vendor components (lint rule) |
| E2E | Playwright | `e2e/**` | Projects at 360, 768, 1440 px × `en`/`bn`; fail on console errors and horizontal scroll; `@axe-core/playwright` |
| Performance | Lighthouse CLI + `scripts/check-bundles.mjs` | Phase 3, 10 | Results recorded in PROGRESS.md |

Gate commands: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` (+ `pnpm e2e` for screens).

---

## 12. Environments and configuration

- `src/lib/env.ts` validates every variable with Zod at startup and prints readable errors. Only `MONGODB_URI`, `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` are required in development.
- `APP_ENV=production` refuses `EMAIL_PROVIDER=console`, `STORAGE_PROVIDER=local` and demo data (D-008, D-024).
- `src/config/limits.ts` holds free-tier and app limits (upload sizes, polling intervals, AI quotas default, pagination sizes).
- `next.config.ts`: `output: "standalone"` when `BUILD_STANDALONE=1` (Docker); Node runtime everywhere; security headers.
- Hosting: Vercel to start (Pro plan needed for a commercial site), Docker image for any other host. `docs/SETUP.md` (Phase 1B) lists the steps and at least two checked alternatives.

---

## 13. Ready for more businesses later (requirements §4.5)

Today every business record carries `businessId`, the seed creates one business, all queries go through `scoped()`, and unique indexes include `businessId`. No multi-business interface exists. How each item on the client's future list would be added:

| Future item | How it would be added |
|---|---|
| Multiple businesses | Resolve the business per request from the host name (`businesses.domains[]`) or a path prefix, in `proxy.ts` and `getBusinessContext()`, instead of the single seeded business. Add a `platform_admin` role outside the business scope. All existing queries already filter by `businessId`. |
| Separate business profile | Already a per-business `businesses` document with logo, contact and social links; the public layout reads it from the request's business context. |
| Separate catalogue | Categories, services, dishes, menus and packages already carry `businessId` and business-scoped unique slugs; seeding runs per business. |
| Separate vendor network | Vendors already belong to one business. A vendor working for several businesses would get one `vendors` profile per business linked to the same user, with the panel showing a business switcher. |
| Separate customer data | `customers` is per business; one user can hold a customer profile in several businesses. Data exports and deletion requests run per business. |
| Separate pricing | Catering config versions, rules, zones, discounts, tax and `pricingRevision` are per business; the engine is already pure and takes the config as input. |
| Separate bookings | Cases, quotations, snapshots and counters are keyed by `businessId`, so numbering restarts per business (`counters` key includes it). |
| Separate financial reports | `core/finance` is pure; report queries already filter by `businessId`; partnership ledgers are per business. |
| Business subscriptions | New `plans` and `subscriptions` collections at platform level, a payment-gateway adapter (the payment interface is kept clean for this), and feature flags checked in guards. |
| Platform commission | New platform-level `platformCommissions` collection computed from completed bookings via `core/finance` (a new pure function), invoiced per business. Kept separate from the business's own commissions (IMP-06). |

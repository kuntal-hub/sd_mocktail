# SD Mocktail & Event Management: Build Requirements

**Audience:** Claude Code. This file is the approved specification for the whole project.
**Owner's rule:** no feature in this file may be dropped, faked or silently simplified. If something cannot be built as written, say so in `docs/PROGRESS.md` and in your reply.

---

## 0. How to use this file

### 0.1 Session protocol

The project is built in **10 phases**, usually one Claude Code session per phase. The user will start a session with only `Phase 4` or `/phase 4`. That must be enough. Everything a new session needs lives in the repository, never in chat history.

When the user names a phase, do this in order:

1. Read `CLAUDE.md`, `docs/PROGRESS.md` and `docs/DECISIONS.md`.
2. Read that phase in section 23 of this file, then **only** the sections it lists under "Read". Do not load the whole file every session.
3. Read `docs/ARCHITECTURE.md`, plus the parts of `docs/DATA-MODEL.md` that the phase touches.
4. Check prerequisites. If an earlier phase is not `DONE`, stop and tell the user which one.
5. If this phase is `IN PROGRESS`, resume from the "Next step" line in `docs/PROGRESS.md`. Do not restart finished work.
6. Write or update `docs/phases/phase-N.md`: a checklist of tasks with the files each one touches. Then build. Do not wait for approval except where this file says **STOP**.
7. Commit after each finished task, with a message such as `phase-4: add catering slab editor`.
8. Update `docs/PROGRESS.md` after every task, not only at the end. A session can end without warning.
9. Finish with the phase gate (0.3), then report: what works, what the user should check by hand, what is still missing, and the next phase number.

If context is running low mid-phase, finish the current task, commit, write the exact next step to `docs/PROGRESS.md`, and tell the user to open a new session and send the same phase number again.

This document has already been through requirements discussion. If a brainstorming or planning skill triggers, treat this file as the approved design and continue. Do not re-ask questions answered here.

### 0.2 Files that carry context between sessions

| File | Purpose |
|---|---|
| `requirements.md` | This file. Do not edit unless the user asks. |
| `CLAUDE.md` | Short standing rules. Loaded automatically. Content in Appendix A. |
| `.claude/skills/phase/SKILL.md` | Makes `/phase N` work. Content in Appendix A. |
| `docs/ARCHITECTURE.md` | Folder structure, layers, request flow, conventions. |
| `docs/DATA-MODEL.md` | Every collection: fields, indexes, relations. |
| `docs/DESIGN-SYSTEM.md` | Tokens, type scale, motion rules, component list. |
| `docs/PROGRESS.md` | Phase status, finished tasks, next step, known gaps. |
| `docs/DECISIONS.md` | Numbered decisions with a one-line reason. |
| `docs/COVERAGE.md` | One row per feature ID in this file: phase, status, file or route, test. |
| `docs/SETUP.md` | Plain steps for accounts, environment variables, deployment. |
| `docs/phases/phase-N.md` | Task checklist for each phase. |

### 0.3 Phase gate

A phase is `DONE` only when all of these are true and you have seen the output yourself:

- `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` all pass.
- The phase's acceptance checks pass.
- New screens were opened in a real browser through Playwright at 360, 768 and 1440 px, with no console errors and no horizontal scroll.
- Customer and vendor screens were checked in both English and Bengali.
- Every button and link added in this phase does something real.
- `docs/COVERAGE.md` and `docs/PROGRESS.md` are up to date.

### 0.4 Honesty rules (from the client; not negotiable)

- No fake payment success. No "Delivered" label on a WhatsApp message whose delivery is unknown.
- No fake AI. If the AI key is missing or a call fails, show the manual planner and call it that.
- No fake or stock event photos presented as the client's work. No invented reviews, ratings, team members, client counts or awards.
- No guessed prices. Missing price means "Price on Request".
- No dead buttons. If something is not available, hide it or label it clearly.
- Seed data for development is marked `isDemo: true`, is blocked in production, and never appears on the public site in production.

---

## 1. Product summary

A premium bilingual website and web application for one business, SD Mocktail & Event Management. Customers browse services, build menus and events with live prices, request quotations, book, and follow their event. Vendors who work with the business handle assigned jobs. The owner runs everything: catalogue, pricing, quotations, bookings, vendors, payments, expenses, profit and partnership accounts.

### 1.1 One application, four areas

This is **one repository, one Next.js application and one deployment**. The panels are route groups that share one database, one pricing engine and one design system.

| Area | Path | Who | Languages |
|---|---|---|---|
| Public website | `/en/...`, `/bn/...` | Everyone | English, Bengali |
| Customer panel | `/en/account/...`, `/bn/account/...` | Customers | English, Bengali |
| Vendor panel | `/en/vendor/...`, `/bn/vendor/...` | Approved vendors | English, Bengali |
| Owner panel | `/admin/...` | Owner only | English |

### 1.2 Access rules

- **ACC-01** Exactly one role has admin access: `owner`. The owner account is created by a command-line script, never through the website.
- **ACC-02** Customers and vendors register themselves. A vendor sees only an "awaiting approval" screen until the owner approves the account.
- **ACC-03** Business partners have **no** login. They exist only as records in the owner's partnership accounts.
- **ACC-04** No other business can register. Vendors are the business's own service providers. This is not a public marketplace.
- **ACC-05** The admin login page is not linked from the public site and is excluded from search engines.

### 1.3 Decisions already made with the user

| Topic | Decision |
|---|---|
| Hosting | Start on Vercel. Code stays host-neutral (section 3.4). |
| Sign-in | Email OTP plus password. Phone number is collected but **unverified**. SMS OTP can be added later. |
| AI | Used in one feature only, the Event Design Studio. Text output only. Manual fallback. |
| Languages | Full Bengali/English switch on website, customer and vendor panels. Admin is English only. This overrides the client document's "entire UI translated" line. |
| Brand | Palette from the client document. No logo exists, so generate one (section 5.2). |
| Photos | The user has real event photos and will put them in `/assets` (section 6). |
| Budget | Free services wherever possible. |

---

## 2. Improvements added to the client's requirements

These fix gaps or contradictions in the original document. They add to it; they remove nothing.

| ID | Problem in the original | What to build |
|---|---|---|
| IMP-01 | Package "base price", "per plate rate" and slab rates can give conflicting totals. | Package pricing works by difference from the central engine (section 9.6), so totals always reconcile. |
| IMP-02 | Prices are asked for by item slab, by guest slab and by catering type in separate places. | One rate table with all three dimensions (section 9.2). |
| IMP-03 | "Mutton Kosha / Chicken Kosha / Paneer" is one course with choices, but would count as three items. | Menus are made of **slots**. A slot counts once, whatever is chosen in it (section 8.3). |
| IMP-04 | Water, papad or paan could push a menu into a costlier slab. | Each dish has a `countsTowardSlab` switch the owner controls. |
| IMP-05 | The net profit formula subtracts discounts from revenue that may already be discounted. | Exact accounting definitions (section 16.2) that avoid double counting. |
| IMP-06 | "Commission" is listed but never defined. | Commission records with a direction: payable (to an agent or referrer) or receivable (from a vendor). |
| IMP-07 | Confirmed prices are locked, yet guest counts often change later. | Change orders: a new quotation revision that the customer accepts. Old snapshots stay untouched. |
| IMP-08 | Payments are recorded manually, with no help for the customer. | UPI QR code and "I have paid" form with reference number and screenshot. Stays "Awaiting verification" until the owner confirms. |
| IMP-09 | Customers may compare vendor "prices" but must never see vendor costs. | Comparison shows only an owner-set public price, never the vendor's rate. |
| IMP-10 | Free hosting has no WebSockets. | Live screens refresh by polling (section 17.4). |
| IMP-11 | Common PDF libraries break Bengali conjuncts. | Print-ready HTML pages and browser-rendered images (section 18.3). |
| IMP-12 | Nothing stops two events exceeding the team's capacity. | Owner sets blocked dates and maximum events per day. Customers see "Check availability", the owner sees a warning. |
| IMP-13 | One owner account holds all financial data. | Optional authenticator-app two-step login for the owner, with recovery codes. |
| IMP-14 | Event photos show real people. | Each gallery item has a "customer agreed to publish" flag. Without it, the item cannot be published. |
| IMP-15 | One late edit could overwrite another; a double tap could submit twice. | Version checks on edits and idempotency keys on submissions and payments. |

---

## 3. Technology

### 3.1 Stack

Versions below were current and mutually compatible on 22 December 2026. In Phase 1, install the latest compatible patch, then pin exact versions in `package.json`.

| Purpose | Choice | Note |
|---|---|---|
| Framework | Next.js 16.5.x, App Router, React 19 | No separate backend. Use server components, server actions and route handlers. |
| Language | TypeScript **6.0.x**, `strict` | **Do not install TypeScript 7.** Next's ESLint configuration requires a version below 6.1. |
| Styling | Tailwind CSS 4, shadcn/ui | Restyle shadcn fully for public, customer and vendor areas. |
| Database | MongoDB Atlas Free, Mongoose 9 | |
| MongoDB driver | `mongodb` **7.x** | **Do not install version 8.** Better Auth's adapter supports 6 and 7, and Mongoose 9 uses 7. Keep a single driver version in the lockfile. |
| Auth | Better Auth 1.7.x with `@better-auth/mongo-adapter`, `emailOTP` and `twoFactor` plugins | |
| Client state | Redux Toolkit | Only for complex builders: menu, event wizard, package and quotation builder. |
| Forms | React Hook Form with Zod 4 | The same Zod schema validates on client and server. |
| Translation | next-intl 4 | |
| Animation | GSAP 3 with `@gsap/react`; Lenis for smooth scroll on public pages only | All GSAP plugins are free. |
| 3D | Three.js with `@react-three/fiber` and `drei` | Landing page and at most one customer-facing moment. |
| Charts | Recharts | Admin and dashboards. |
| Media | Cloudinary free plan, behind a storage interface | |
| Email | Nodemailer over SMTP by default; Resend as an option | Section 17.2. |
| AI | `@google/genai`, model name from an environment variable | Section 14.1. |
| Tests | Vitest, `mongodb-memory-server` (replica set mode), Playwright | |
| Package manager | pnpm | |

### 3.2 Agent skills for animation and design

In Phase 1, install these into the project if `.claude/skills` does not already have them:

```bash
npx -y skills add greensock/gsap-skills --agent claude-code -y
npx -y skills add cloudai-x/threejs-skills --agent claude-code -y
npx -y skills add anthropics/skills --skill frontend-design --agent claude-code -y
```

The GSAP set is official. The Three.js set is a community package. Read a skill before relying on it, and prefer the library's own documentation if they disagree. Commit the skills so every later session has them. Use the relevant skills whenever a phase builds public or customer-facing UI.

### 3.3 Free service limits that shape the design

| Service | Limit | Consequence |
|---|---|---|
| MongoDB Atlas Free | 512 MB including indexes, 100 operations per second, 32 MB in-memory sort | Never store files in the database. Index every list query. Paginate everything. Use lean reads. |
| Vercel Hobby | Cron jobs run at most once a day, at an imprecise time | One daily job. Everything else is computed when read. |
| Vercel functions | Small request bodies (4.5 MB is the safe limit) | Browser uploads go directly to Cloudinary with a signed request. |
| Gmail SMTP | Limited daily sends | Email only for important events. In-app notifications cover the rest. |
| Gemini free tier | Text only for current models; Google may use free-tier inputs to improve its products | Never send names, phone numbers, emails or addresses to it. |

Limits change. Put them in configuration, not scattered through code, and check the provider's page if behaviour differs.

### 3.4 Host-neutral rules

- Do not use Vercel-only products: no Vercel KV, Blob, Postgres, Edge Config or Queues.
- Use the Node.js runtime for all server code. Do not write files to the local disk at runtime.
- `next.config.ts` supports `output: "standalone"`. Provide a working `Dockerfile`.
- Cron logic lives in `POST /api/cron/daily`, protected by `CRON_SECRET`. `vercel.json` is only one possible caller; `docs/SETUP.md` explains the alternatives.
- All settings come from environment variables, validated by Zod at startup with readable errors.
- `docs/SETUP.md` must say plainly: Vercel's free Hobby plan is for non-commercial use, so a live business site needs the Pro plan or another host. List at least two alternatives that you have checked at the time.

### 3.5 Environment variables

Create `.env.example` with a comment on each: `APP_URL`, `MONGODB_URI`, `MONGODB_DB`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `EMAIL_PROVIDER` (`console` | `smtp` | `resend`), `EMAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `RESEND_API_KEY`, `STORAGE_PROVIDER` (`local` | `cloudinary`), `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `AI_PROVIDER` (`none` | `gemini`), `GEMINI_API_KEY`, `GEMINI_MODEL`, `CRON_SECRET`, `DEFAULT_LOCALE`.

The app must run in development with only `MONGODB_URI` and the two auth values. `console` email prints OTP codes to the terminal and `local` storage writes to a git-ignored folder. Both are refused in production.

---

## 4. Architecture

### 4.1 Folder structure

Phase 1 may refine this, but must keep the layer boundaries.

```text
/
├─ requirements.md  CLAUDE.md  .env.example  Dockerfile
├─ assets/                       raw photos from the user (section 6)
├─ docs/                         context files (section 0.2)
├─ messages/en/*.json  bn/*.json translations, one file per area
├─ scripts/                      create-owner, seed, import-assets, backup, restore
├─ public/                       optimised static files, fonts, 3D models
├─ e2e/                          Playwright tests
└─ src/
   ├─ app/
   │  ├─ [locale]/(site)/        public website
   │  ├─ [locale]/(auth)/        customer and vendor sign-in
   │  ├─ [locale]/account/       customer panel
   │  ├─ [locale]/vendor/        vendor panel
   │  ├─ [locale]/r/[token]/     public RSVP and shared links
   │  ├─ admin/                  owner panel
   │  ├─ print/                  quotation, receipt, menu, invitation
   │  └─ api/                    auth, uploads, cron, export, polling
   ├─ modules/<name>/            one folder per business module
   │  ├─ model.ts                Mongoose schema
   │  ├─ schema.ts               Zod input schemas
   │  ├─ service.ts              business rules and transactions
   │  ├─ queries.ts              reads
   │  ├─ dto.ts                  owner, customer, vendor and public shapes
   │  ├─ actions.ts              server actions (thin)
   │  └─ components/
   ├─ core/
   │  ├─ pricing/                pure pricing engine, no I/O
   │  ├─ finance/                pure accounting functions, no I/O
   │  ├─ money.ts  dates.ts  ids.ts  permissions.ts  audit.ts  errors.ts
   │  └─ workflow/               booking state machine
   ├─ components/ui  motion  three  brand
   ├─ lib/                       db, auth, email, storage, ai, rate-limit
   └─ store/                     Redux slices for the builders
```

### 4.2 Layer rules

- `core/` has no database, network or React imports. It is tested directly.
- Only `modules/*/service.ts` writes to the database.
- Server actions and route handlers do four things: check session and role, validate with Zod, call a service, return a DTO.
- **Every response passes through a DTO.** Never return a raw database document. Customer and vendor DTOs are separate types with no cost, margin, commission or partner fields (section 19.2).
- Any change to more than one collection uses a MongoDB transaction.
- All dates are stored in UTC and shown in `Asia/Kolkata`. An event date is a calendar date plus local start and end times.

### 4.3 Money

- Store and calculate in **integer paise**. Never use floating-point rupees.
- Round each line to the nearest paisa. Round only the final total to the nearest rupee, and show the rounding as its own line if it is not zero.
- Display with Indian grouping: `₹1,14,000`. Use Western digits for money, dates and IDs in both languages so figures copy correctly.

### 4.4 IDs

People see readable numbers. URLs and references use database IDs or random tokens.

`SD-ENQ-2026-0001`, `SD-BK-2026-0001`, `SD-QT-2026-0001-R2` (revision), `SD-RC-2026-0001` (receipt), `SD-EX-2026-0001`, `SD-VP-2026-0001`, `SD-TS-2026-0001`.

Numbers come from an atomic counter collection and are never reused.

### 4.5 Ready for more businesses later

Every business record carries `businessId`. One business is created by the seed. All queries go through a helper that adds `businessId`. Unique indexes include it. Do not build any interface for multiple businesses, subscriptions or platform commission. In `docs/ARCHITECTURE.md`, describe in one page how each item on the client's future list would be added: multiple businesses, separate profile, catalogue, vendor network, customer data, pricing, bookings, financial reports, subscriptions and platform commission.

---

## 5. Design

### 5.1 Direction

The public site and customer panel must look like a high-end hospitality brand, not a software template. The idea to build around is the business itself: **a crafted drink and a Bengali celebration.**

Two motifs carry the whole brand:

1. **The pour.** Liquid gold and deep green, glass, light passing through a drink.
2. **Alpona.** Original line ornament inspired by the hand-painted floor art of Bengali celebrations. Use it for section transitions, frames and empty states. Draw original SVG paths; do not copy an existing artwork.

Avoid: purple gradients, floating glass cards everywhere, identical three-column icon grids, centred everything, emoji as icons, counters with invented numbers.

### 5.2 Logo

No logo exists. In Phase 1, create an original SVG mark that joins the letters **SD** with a glass or pour shape, and a wordmark in English and Bengali. Deliver: full lockup, mark only, one-colour version, favicon set, app icon and social share image. Make **three options** on a preview page at `/admin/brand-preview` (development only until sign-in exists). Use option 1 by default and let the user choose. The owner can replace the logo at any time in Business Profile.

### 5.3 Colour

From the client document, extended with the shades that accessibility needs:

| Token | Value | Use |
|---|---|---|
| `forest` | `#123D32` | Main brand surface; text on ivory (contrast 11.4:1) |
| `emerald` | `#174B3B` | Raised dark surfaces |
| `gold` | `#D6B36A` | Ornament, large accents, text on dark green (6.1:1), main button on dark |
| `gold-ink` | `#7A5C1E` | Gold-toned **text on light** (5.9:1) |
| `ivory` | `#FAF8F2` | Main light background |
| `white` | `#FFFFFF` | Cards |
| `charcoal` | `#22282A` | Body text |

`gold` on `ivory` is only 1.9:1. **Never use it for text or meaningful icons on a light background.** Add success, warning, danger and info colours that sit well with this palette and pass 4.5:1.

### 5.4 Typography

- **Display:** Tiro Bangla. It covers Bengali and Latin in one design, so both languages feel like the same brand.
- **Interface and body:** Anek Bangla (variable, Bengali and Latin).
- Self-host through `next/font`. Subset by script. Preload only what the first screen needs.
- Bengali needs more line height than English (about 1.7 for body, 1.35 for headings) and must never use negative letter spacing or be split into single characters. **Do not run character-level text animation on Bengali.** Animate by word or line, because splitting breaks conjuncts.
- Prices use tabular figures. If the body font lacks them, choose a companion font for numbers.
- Allow for Bengali text being up to 40% longer. No fixed-width buttons or single-line truncation of important text.

### 5.5 Landing page

Sections, in order. Each shows real data only, and hides or shows an honest alternative when there is none.

1. **Hero: The Pour.** A 3D mocktail glass with refractive glass, liquid that reacts softly to pointer or tilt, a gold rim and a citrus garnish. Headline, one line of support, two buttons: "Get a Quote" and "Build Your Event". As the visitor scrolls, the camera sinks through the drink and the page surfaces on ivory.
2. **What we do.** Services introduction, with the 12 categories as an interactive index. Hovering or focusing a name reveals its image and summary. On mobile it is a swipeable list.
3. **Popular services.**
4. **Catering highlight: Build your plate.** An interactive thali. The visitor taps dishes and they arrive on the plate. The item count and slab update live using the real pricing engine. If rates are not configured, show the count and "Price on Request". Ends with "Continue in Menu Builder", carrying the selection over.
5. **Featured packages.**
6. **Celebrations.** A pinned horizontal journey through the six event types on desktop, using real photos. A normal vertical list on mobile.
7. **Recent event gallery**, with a smooth expand-to-lightbox transition.
8. **Why choose us.** Statements the owner can edit. No invented numbers.
9. **Booking process.** A line that draws itself through the steps: Plan, Customise, Quotation, Advance, Celebrate.
10. **Customer reviews and testimonials.** Approved reviews only.
11. **Final call to action** with quote button, contact and WhatsApp.
12. **Footer** with address, map link, service areas, social links and policies.

Always visible: header with language switch and sign-in menu, WhatsApp button, and "Get a Quote".

### 5.6 Motion

| Required by client | How |
|---|---|
| Smooth page transitions | Short fade and rise. Never delay navigation by more than 250 ms. |
| Card entrance | Staggered on first view only |
| Hover and button interaction | 120 to 200 ms, transform and opacity only |
| Modal, drawer, expand and collapse | 200 to 300 ms, interruptible |
| Progress animation | Wizard steps, booking timeline |
| Number counter | Prices and dashboard totals animate from the old value to the new one |
| Skeleton loading | Matches the final layout, so nothing jumps |

Rules:

- Public pages may be expressive. Customer panel is calm. Vendor and admin panels are quick and minimal.
- Respect `prefers-reduced-motion`: no scroll effects, no 3D motion, instant transitions.
- Use `useGSAP` with proper cleanup. Refresh ScrollTrigger after fonts and images load.
- 3D loads only after the main content has painted, and only if the device can handle it. Otherwise show a rendered still image. Skip it for data-saver mode, reduced motion and devices without adequate WebGL.
- Pause 3D rendering when off-screen or when the tab is hidden. Cap pixel ratio at 1.75.
- All content is readable and all buttons work without JavaScript animation.

### 5.7 Performance and accessibility targets

- Mobile Lighthouse on the landing page: Performance 85+, Accessibility 95+, SEO 95+, Best Practices 95+.
- Largest Contentful Paint under 2.5 s and layout shift under 0.1 on simulated 4G. The largest element is text or an image, not the 3D canvas.
- First-load JavaScript for the landing page under 200 KB compressed, excluding the lazy 3D bundle. The 3D bundle and model together under 450 KB compressed.
- Three.js must not be in the bundle of the customer, vendor or admin panels.
- WCAG 2.2 AA: keyboard access, visible focus, labels, live-region announcements for price changes, touch targets of at least 44 px.

### 5.8 Responsive

Must work at 320, 360, 375, 390, 430, 768, 1024 and 1440 px. On mobile:

- Panels use a bottom navigation with up to five items and a "More" sheet.
- Tables become cards.
- The price summary is a sticky bottom bar that expands into the full breakdown.
- Long forms are split into steps.

---

## 6. Real photos: the assets folder

The user will drop original photos and videos here. Create the folders with a `README.md` in simple language.

```text
assets/
├─ event-photos/wedding  reception  birthday  engagement  annaprashan  corporate
├─ catering/  decoration/  photography/  mocktail/  food/
├─ team/  hero/  videos/  brand/
└─ README.md
```

Optional details: a subfolder per event, such as `event-photos/wedding/2026-02-roy-family/`, may contain an `info.json` with title (English and Bengali), date, guest count, services, theme, budget range and `consent`.

`pnpm assets:import` must:

- Read every folder, take the category from the folder name, and fix rotation.
- **Remove GPS and other personal metadata.**
- Create optimised AVIF and WebP sizes and a blur placeholder, then upload through the storage interface.
- Create a gallery item for each, as **unpublished**, linked to its category.
- Skip files already imported, using a content hash. Report what was added, skipped or failed.
- Handle HEIC phone photos, or say clearly which files need converting.

The owner then reviews, tags and publishes items from the admin gallery, including in bulk.

Raw files are git-ignored (keep the folders and README) and excluded from deployment, because they are large. The README tells the user to keep a backup. Until photos exist, use branded illustration and ornament, never stock photography. Dish pictures without a real photo use an illustrated category icon.

---

## 7. Public website

Everything below is editable by the owner unless noted. Public pages are server-rendered and cached, and refresh when the owner changes content.

| ID | Page or feature | Requirements |
|---|---|---|
| PUB-01 | Home | Section 5.5 |
| PUB-02 | About Us | Business story, values, Our Team |
| PUB-03 | Services | 12 categories, filter and search |
| PUB-04 | Service detail | Name, description, gallery, details, available packages, pricing or "Price on Request", availability, service locations, additional options, enquiry button, booking request button |
| PUB-05 | Catering | The four catering types compared, sample menu, link to Menu Builder and Catering Base Package |
| PUB-06 | Packages | Filter by event type, category, guest count and price. Detail page with inclusions, exclusions, menu, add-ons, terms, "Customise" button |
| PUB-07 | Build Your Own Event | Works without an account. Sign-in is required only to save to the cloud, share or submit. The draft survives sign-up. |
| PUB-08 | Gallery | Real photos and videos. Filter by event type, decoration, catering, photography, theme and budget range |
| PUB-09 | Themes & Inspiration | Six theme collections (section 14.8) |
| PUB-10 | Reviews | Approved reviews with service ratings |
| PUB-11 | Contact | Form, phone, email, address, map, hours, WhatsApp |
| PUB-12 | Our Team, Service Areas, FAQ | Owner-managed. Hidden from navigation when empty |
| PUB-13 | Terms, Privacy, Cancellation & Refund | Provide sensible draft text marked "Draft: owner must review", shown to the owner as a to-do. Do not invent legal facts such as registration numbers. |
| PUB-14 | Quick quote | Short form: event type, date, location, guests, services, name, phone, email. Creates a real enquiry. |
| PUB-15 | WhatsApp click-to-chat | `wa.me` link with a helpful prefilled message in the current language |
| PUB-16 | Map | Lightweight: a styled static card that loads the Google Maps embed on tap. No paid API key. |
| PUB-17 | Social links | From Business Profile |
| PUB-18 | Navigation | Home, About Us, Services, Catering, Packages, Build Your Own Event, Gallery, Reviews, Contact, Customer Login, Vendor Login |
| PUB-19 | Search engines | Metadata per page and language, `hreflang`, sitemap, robots, LocalBusiness and FAQ structured data, share images |
| PUB-20 | Spam protection | Honeypot, timing check and rate limit on public forms |

**Language behaviour (PUB-21):** the address carries the language. The switcher keeps the visitor on the same page. The default is English. On a first visit, show a small dismissible prompt: "বাংলায় দেখুন". Remember the choice in a cookie and in the account.

---

## 8. Catalogue

### 8.1 Services

- **SRV-01** Seed the 12 categories: Catering; Decoration; Lighting; Photography & Videography; Makeup & Styling; Mocktail & Beverage; DJ & Sound System; Tent & Furniture; Flower Decoration; Hospitality & Staff; Transport; Custom Services. The owner can add, edit, reorder, activate and archive categories and subcategories.
- **SRV-02** Service fields: name and description (English and Bengali), images, details, included items, additional options, service locations, availability, status, featured, popular, linked packages.
- **SRV-03** Add-on services needed by the event wizard are seeded too: stage decoration, entrance decoration, mandap, return gifts, invitation cards, extra counters, special arrangements.
- **SRV-04** Each service can have several pricing rules. Supported types: Fixed, Per Person, Per Plate, Per Unit, Per Hour, Per Day, Per Trip, Quantity Based (tiers), Guest Count Based (tiers), Custom, Price on Request.
- **SRV-05** For each rule the owner sets, separately: selling price, internal cost, additional charges and vendor rate. Only the selling price and additional charges can reach a customer.
- **SRV-06** Rules can have minimum and maximum quantity, minimum charge, and start and end dates.
- **SRV-07** Archiving a service keeps it in old bookings. Drafts that contain it show a clear notice and an alternative.

### 8.2 Food catalogue

- **FOOD-01** Fields: Bengali name, English name, image, category, veg or non-veg, normal or premium, selling price, internal cost, premium surcharge per plate, description, availability, alternatives, `countsTowardSlab`, active or inactive.
- **FOOD-02** Categories: Rice, Roti/Naan, Dal, Vegetable, Fish, Chicken, Mutton, Paneer, Starter, Salad, Chutney, Papad, Sweet, Ice Cream, Beverage, Live Counter, Custom Food Items.
- **FOOD-03** Quick add, bulk edit, CSV import and CSV export for the owner.
- **FOOD-04** Meaning of the price fields, shown as help text in the admin:
  - A **normal** dish is covered by the slab rate. Its selling price is only a reference and is used if the dish is sold separately.
  - A **premium** dish adds its surcharge per plate on top of the slab rate. If the surcharge is empty, the dish is "Price on Request". The owner enters 0 if it is included.
  - A **live counter** is charged through its own counter rule and by default does not count toward the slab.
- **FOOD-05** Customers can never change a dish price. The server ignores any price sent by a browser.

### 8.3 Menus

- **MENU-01** A menu is an ordered list of sections. Each section has **slots**. A slot holds one dish, or a set of options with a rule: "choose one" or "served as alternatives" (for example, a vegetarian alternative for some guests).
- **MENU-02** A slot counts as **one** item if its chosen dish counts toward the slab. With several alternatives served, it still counts as one, and the highest premium surcharge among them applies.
- **MENU-03** The owner can create, edit, duplicate, archive and feature menu templates.
- **MENU-04** Seed this editable sample, **Bengali Wedding Catering, 800 guests**. Provide Bengali names.
  - *Starter / Stall:* Coffee; Fuchka; Chilli Baby Corn; Chicken Tikka; Chicken Reshmi Kebab.
  - *Main course:* Mineral Water; Salad; Baby Naan / Puri / Radhaballabhi; Chana Masala; Basanti Pulao; White Rice; Mixed Vegetable; Doi Katla; Mutton Kosha / Chicken Kosha / Paneer (veg alternative); Tomato / Khejur Chutney; Papad; Sandesh / Nolen Gurer Rosogolla; Mishti Doi / Ice Cream; Paan Masala.
  - That is 19 slots. Seed the dishes with **no prices**, so the sample shows "Price on Request" until the owner sets them.

### 8.4 Customer Menu Builder

- **MB-01** Search in Bengali, English or common Latin spellings, such as "kosha mangsho" finding কষা মাংস. Store optional search keywords per dish.
- **MB-02** Category filter, veg/non-veg filter, premium filter, live counters.
- **MB-03** Add, remove, replace (with suggested alternatives), reorder.
- **MB-04** Start from an empty menu, a template or a saved menu.
- **MB-05** Live price panel (section 9.5) and menu preview.
- **MB-06** Save, rename, duplicate, reopen, delete. Works offline-tolerantly: unsaved changes stay in the browser until the server confirms them.
- **MB-07** Share by private link (view only, can be revoked), by WhatsApp, or with family members (section 14.11).
- **MB-08** Undo for the last removal.
- **MB-09** Show how close the menu is to the next slab, for example "1 more item keeps the same rate".

---

## 9. Central pricing engine

This is the most important code in the project. **One engine** in `src/core/pricing` serves independent catering, the Catering Base Package, package customisation, Build My Own Event and the owner's quotations. Nobody writes price arithmetic anywhere else.

### 9.1 Principles

- Pure functions: configuration and selection go in, a breakdown comes out.
- The browser may run it for an instant preview. **The server always recalculates before saving**, and its result wins. If the two differ, tell the customer the price was updated.
- The configuration sent to a browser contains selling prices only. Costs are calculated by a separate server-only function.
- Each result includes the configuration version, so it can be explained later.
- A missing price never becomes zero and never becomes a guess.

### 9.2 Catering rate table

A rate is found by **catering type × item slab × guest slab**.

- Item slabs are seeded as 1–6, 7–10, 11–14, 15–18, 19+. Guest slabs are seeded as 1–99, 100–199, 200–499, 500–799, 800+. The owner can edit both.
- The editor rejects gaps, overlaps and inverted ranges.
- Each cell holds a selling rate per plate and an internal cost per plate. Both can be empty.
- A cell may be marked "any item count". This suits Serving Only.
- Lookup order: exact item slab, then "any item count", then Price on Request. Never borrow a neighbouring cell.
- The admin editor is a spreadsheet-like grid per catering type, with copy, percentage adjust, and a test calculator beside it.
- Changes are saved as a new version with a date. Existing quotations keep the version they used.

### 9.3 Catering types

| Type | Food | Serving | Rules |
|---|---|---|---|
| `FOOD_ONLY` | Yes | Never automatic | Serving appears only if the customer adds it |
| `SERVING_ONLY` | **Never** | Yes | Food cost, surcharges and dish charges are impossible. The menu may be recorded for information. |
| `FOOD_SERVING` | Yes | Yes | The owner decides what is included |
| `COMPLETE` | Yes | Yes | Menu planning, preparation, ingredients, cooking, transport, buffet setup, serving staff, plates and crockery, water service, management, cleanup, additional counters |

**Components:** serving staff, buffet setup, buffet management, plate distribution, water service, table service, utensils and crockery, transport, cleanup, additional counters, catering management. For each type, the owner marks every component as **included in the rate**, **optional extra** or **not offered**. Optional components use the pricing types from SRV-04, plus "one per N guests" for staff.

Serving in `FOOD_SERVING` is either included in the rate (default) or charged separately. The breakdown shows "Included" or an amount, never both.

### 9.4 Calculation

```text
perPlateRate   = tableRate(type, itemCount, guests) + sum of premium surcharges
foodSubtotal   = perPlateRate × guests            (0 for SERVING_ONLY)
servingCharges = serving-only rate × guests, or separately charged serving components
estimate       = foodSubtotal + servingCharges + counters + add-ons
                 + transport and setup − valid discounts + tax (only if enabled)
```

- **Location:** the owner defines service zones with a transport rule. A zone without a rule makes only the transport line "Price on Request".
- **Discounts:** percentage or fixed, with optional cap, minimum order, dates and event types. Only the single best automatic discount applies. The owner can add a manual discount in a quotation. The total never goes below zero.
- **Tax:** off by default. If the owner enables GST, set the rate and whether prices include it, and show it as its own line.

### 9.5 Result

The engine returns a status:

- `PRICED`: everything has a price.
- `PARTIAL`: known lines are added up and shown as "₹1,14,000 + items on request", with those items listed.
- `ON_REQUEST`: the main rate is missing, so no total is shown.

The live panel shows: selected food items, total item count, premium item count, applicable slab, per plate rate, guest count, food subtotal, serving charges, additional counter charges, other charges, discount and final estimated price. Every total carries the label "Estimate. Final price is confirmed in your quotation."

### 9.6 Package pricing

A package has a base price for a stated set: base menu, base guest count, base catering type and included services.

```text
final = basePrice + [engine(customised catering) − engine(base catering)]
        + added services − removed optional services + quantity changes
        + upgrades + additional charges − discount
```

- An uncustomised package always costs exactly its base price.
- To label the difference, change one thing at a time in this order: menu, premium dishes, catering type, guest count, services. Each step's change becomes the matching line. The lines always add up exactly to the total.
- The owner may set a special per plate rate for a package. The difference from the engine's rate at the base set is stored as an offset and carried through every customisation.
- If a rate needed for the comparison is missing, the result is `PARTIAL` or `ON_REQUEST`.
- Required services cannot be removed. Optional ones can, and show their saving.
- Lines shown: original base price, menu price difference, additional guest cost, added services cost, removed optional service savings, quantity change, upgrade cost, discount, additional charges, final estimated price.

### 9.7 Required test cases

Use this **test-only** configuration. These are not real prices and must never be seeded as real ones.

- Food Only rate by item slab: 1–6 ₹300, 7–10 ₹400, 11–14 ₹500, 15–18 ₹600, 19+ ₹700. Food + Serving adds ₹80. Complete adds ₹150.
- Guest slabs: 1–199 no change, 200–499 minus ₹20, 500+ minus ₹40.
- Serving Only, any item count: ₹90, ₹80, ₹70 by guest slab.
- Serving staff ₹800 each, one per 25 guests rounded up. Buffet setup ₹5,000. Utensils ₹15 per plate. Fuchka counter ₹6,000. Zone B transport not configured.

| # | Selection | Expected |
|---|---|---|
| 1 | Food Only, 10 items, 300 guests | ₹380 × 300 = **₹1,14,000**; serving ₹0 |
| 2 | Case 1 plus 4 items = 14 | ₹480 × 300 = **₹1,44,000** |
| 3 | Case 2 as Food + Serving | ₹560 × 300 = **₹1,68,000**; serving "Included" |
| 4 | Case 2 as Complete | ₹630 × 300 = **₹1,89,000** |
| 5 | Case 2 as Serving Only, plus buffet and utensils | Food **₹0**; 24,000 + 5,000 + 4,500 = **₹33,500** |
| 6 | Case 2 plus serving staff | 12 staff, ₹9,600; total **₹1,53,600** |
| 7 | Food Only, 8 items, 50 guests | ₹400 × 50 = **₹20,000** |
| 8 | Complete, 18 items, 800 guests, premium surcharges ₹60 and ₹40, one fuchka counter, 5% discount capped at ₹20,000 | ₹810 × 800 = 6,48,000; + 6,000 − 20,000 = **₹6,34,000** |
| 9 | Case 1 with Zone B transport | `PARTIAL`: ₹1,14,000 + transport on request |
| 10 | Food Only, 10 items, 199 then 200 guests | **₹79,600**, then **₹76,000** |
| 11 | Food Only, 10 items, 100 and 500 guests | **₹40,000** and **₹1,80,000** |
| 12 | Package: 10 items, 300 guests, Food + Serving, base ₹1,35,000; change to 14 items and 350 guests | +30,000 menu, +28,000 guests = **₹1,93,000** |
| 13 | Case 12, also changed to Complete | +30,000 menu, +21,000 upgrade, +31,500 guests = **₹2,17,500** |

Case 10 shows that crossing a guest slab can lower the total. That is correct. Show a hint such as "One more guest moves you to a lower rate."

Also test: property-based checks that lines always sum to the total; no food line can exist in Serving Only; no automatic serving in Food Only; the browser and server results match; original package template unchanged after customising; slab boundaries; empty cells; negative, zero and very large quantities.

---

## 10. Packages

- **PKG-01** Categories: Basic, Classic, Premium, Luxury, Custom. Event types: Wedding, Reception, Birthday, Engagement, Annaprashan, Corporate Events. The owner can add event types.
- **PKG-02** One **Catering Base Package** is seeded as an unpriced, unpublished template. It is catering only. No other service is compulsory. Customers can book it alone and customise the menu.
- **PKG-03** The owner can create unlimited packages with: name, description, event type, images, base price, guest capacity, included services, included menu, per plate rate, included service value, optional add-ons, excluded services, terms, discounts, active or inactive.
- **PKG-04** Customisation rules per package: which parts can change, minimum and maximum guests, required services.
- **PKG-05** Customers can: add, remove or replace dishes; add premium dishes; change guest count; change catering type; add counters, serving staff, utensils, buffet setup; change decoration theme; add photography, mocktail, lighting, furniture, transport and other services; write special requirements.
- **PKG-06** Customising creates the customer's **own copy**. The original template is never changed. If the template changes later, the customer's draft shows "This package was updated" with a choice to keep or refresh.
- **PKG-07** The builder shows a warning to the owner if the base price is below internal cost.

---

## 11. Build My Own Event

A 10-step wizard. Steps can be revisited in any order after step 1, and steps for unselected services are skipped.

| Step | Contents |
|---|---|
| 1. Event details | Event type, date, start time, end time, venue, location, guest count, duration (calculated), indoor/outdoor, veg/non-veg/both, special requirements |
| 2. Budget | Exact, range, or per person; then flexible or strict maximum |
| 3. Services | Choose from all services |
| 4. Catering | Type, menu builder, guest count, food selection, premium items, serving options, counters |
| 5. Decoration | Theme, stage, flowers, lighting, entrance, mandap |
| 6. Other services | Photography, videography, makeup, mocktail, DJ, tent, furniture, staff, transport |
| 7. Add-ons | Return gifts, invitation cards, extra counters, special arrangements |
| 8. Live budget summary | All selected services with prices together, compared with the budget |
| 9. Final preview | Event details, services, menu, guest count, budget, estimated total |
| 10. Save and submit | Save draft, reopen, edit, share, request quotation, submit enquiry |

- **BME-01** Autosave after each change, in the browser at once and on the server when signed in. Show "Saved" only after the server confirms.
- **BME-02** Running total visible from step 3 onward.
- **BME-03** Over budget: show by how much, and offer the Budget Optimizer. A strict maximum adds a clear warning but never blocks an enquiry.
- **BME-04** Event dates must be in the future and respect the owner's minimum notice. Handle events that end after midnight.
- **BME-05** A blocked or full date shows "Please check with us for this date" and still allows an enquiry.
- **BME-06** Submitting creates an enquiry number and a booking case, freezes a copy of the request, and shows a proper confirmation page.
- **BME-07** Customers can also book a single service without the full wizard: only catering, only decoration, only photography and so on.

---

## 12. Customer panel

**Navigation:** Dashboard, All Services, Packages, Build My Own Event, Budget Planner, Menu Builder, Gallery, My Bookings, Notifications, My Account.

- **CUS-01 Registration:** name, email, phone, password. Verify email by OTP. Phone is validated as an Indian mobile number and labelled unverified in the owner's view.
- **CUS-02 Sign-in:** by password or email OTP. Forgot password by email OTP.
- **CUS-03 Profile:** name, phone, email, address, saved addresses, language, notification choices, change password, sign out of other devices, request account deletion.
- **CUS-04 Dashboard:** upcoming events, total bookings, pending quotations, confirmed bookings, payment summary, pending due, recent notifications, saved packages, saved menus. New customers see a helpful start screen, not a page of zeros.
- **CUS-05 Budget Planner:** set a budget, divide it by service, compare planned with estimated, open the optimizer.
- **CUS-06 My Bookings:** history, upcoming, booking ID, status timeline, services, menu, documents.
- **CUS-07 Quotations:** view, see every revision with differences highlighted, request changes with a comment, accept or reject with a reason.
- **CUS-08 Payments:** advance, partial payments, due amount, history, receipts, pay by UPI (section 15.4).
- **CUS-09 Cancellation:** request with a reason, see policy and status, see refund status.
- **CUS-10 Reviews:** after completion only. Overall rating, per-service rating, text, optional photos, event type.
- **CUS-11 Saved items:** events, packages, menus, designs, invitations.
- **CUS-12 Family members:** section 14.11.
- **CUS-13** WhatsApp contact on every booking, with the booking number prefilled.

Customers never see internal cost, vendor rate, margin, profit, commission or partner data anywhere, including page source and network responses.

---

## 13. Vendor panel

- **VEN-01** Registration: business information, contact person, services, service areas, email OTP, password. Status: pending, approved, rejected (with reason), suspended.
- **VEN-02** Documents: private upload, visible only to that vendor and the owner, through expiring links. Do not require identity numbers to be typed into fields.
- **VEN-03** Dashboard: new assignments, pending requests, accepted bookings, upcoming events, completed events, pending payments, recent notifications.
- **VEN-04** My Services and My Rate Card. Changes to rates go to the owner for approval and never affect customer prices directly.
- **VEN-05** Availability calendar: available, busy, blocked. Assignments mark dates automatically. Warn on a clash.
- **VEN-06** Service areas. Portfolio upload, visible publicly only after owner approval.
- **VEN-07** Assignments: accept, or reject with a reason; submit a quotation (amount, breakdown, notes, validity); revise it when asked.
- **VEN-08** Assigned booking details: event type, date, time, venue, guests, their services, relevant menu or requirements, customer's first name. The customer's phone number appears only after the booking is confirmed and the owner allows it for that assignment.
- **VEN-09** Progress updates and completion photos.
- **VEN-10** Payment status and history for their own work. Customer feedback on their service. Performance history: jobs completed, acceptance rate, average rating.
- **VEN-11** Notifications and account settings.

**Vendors must never see:** other vendors' information or quotations, business profit, the customer's selling price or total, or any way to change package or menu prices.

---

## 14. The 12 customer attraction features

### 14.1 AI Event Design Studio (the only AI feature)

- **Input:** event type, theme, budget, preferred colours, indoor/outdoor, optional reference image, free text.
- **Output:** a concept name and story, colour palette, decoration plan by area (entrance, stage, seating, tables, lighting, flowers), menu mood, and a list of matching services. All text is in the customer's language.
- **Images:** matching **real gallery photos** and theme illustrations, chosen by the app from tags. The AI does not generate or pretend to generate photos.
- Services suggested by the AI must match real catalogue entries. Validate the reply with Zod and discard anything unknown. **Prices come only from the pricing engine, never from the AI.**
- Label results "AI-assisted idea". The customer can edit, save, and send to the event wizard.
- Without a key, on error, or when the daily limit is reached, show the **Manual Theme Planner**: choose theme, palette and décor per area from owner-managed options. It has the same save and "use in my event" steps and carries no AI wording.
- Limits per customer and per day are owner-configurable. Before an image is uploaded, say that it is sent to an outside AI service. Send no personal details.

### 14.2 Smart Budget Optimizer (rule-based, not AI)

Given a budget, guest count, event type and which services are "must have" or "nice to have", suggest combinations that fit. Options include changing the catering type, swapping premium dishes for their alternatives, moving to a lower item slab, choosing a different package tier, or dropping optional services. Every suggestion is priced by the engine and shows the exact saving. Apply with one tap, with undo. Anything with "Price on Request" is never presented as fitting the budget. Do not call it AI.

### 14.3 Digital Menu Designer

Turn a saved menu into a menu card in Bengali, English or both. At least 6 original templates in different styles. Edit title, names, date, message and colours. Preview, save, share link, image download, print or save as PDF.

### 14.4 Smart Invitation Maker

At least 8 original templates in Bengali and English across the event types. Custom text, event details, optional photo, preview, save, share, image and PDF export. Can carry the RSVP link and its QR code.

### 14.5 Real Event Gallery

Section 7 (PUB-08) and section 18.1.

### 14.6 Guest Management & RSVP

Guest list with add, CSV import and paste from a list; groups; invitation status; RSVP; attendance; confirmed guest count. Each guest or family gets a private link needing no login: attending or not, number of people, food preference, message. Attendance check-in on the day.

**Catering quantity adjustment:** compare the confirmed count with the booked count and offer "Update guest count". Before confirmation it updates the draft. After confirmation it creates a change request for the owner. It never changes a confirmed price by itself.

Invitation status is "Link shared", not "Delivered". Status moves to "Opened" only when the link is really opened.

### 14.7 Event Planning Timeline

Tasks generated backwards from the event date: booking, advance payment, catering finalisation, decoration planning, vendor confirmation, final payment, event day preparation. The owner edits the default template. Customers can add tasks, mark done and assign to family. Tasks linked to real events, such as advance received, complete themselves.

### 14.8 Theme & Inspiration Gallery

Bengali Traditional, Royal, Floral, Minimal, Modern, Rustic. Each has a story, palette, décor ideas, matching services and real photos where tagged. Illustrations are labelled as inspiration. "Use this theme" sends it to the wizard.

### 14.9 Food Tasting Booking

Request with vendor or kitchen, date, time, participants, menu selection, tasting charge and availability. Owner approves, proposes another time or declines. Reminder before the date. If a charge applies, it is recorded as a payment. A setting can deduct it from the final bill.

### 14.10 Compare Services & Vendors

Compare up to 3 on desktop, 2 on mobile: portfolio, services, availability on the chosen date, service area, price and genuine reviews. Only approved, owner-published vendors appear. Price is the owner's public "from" price or "Price on Request" (IMP-09). A preferred vendor is passed on with the enquiry. The owner's Featured Vendors appear first, with a "Featured" label.

### 14.11 Family Collaboration

Invite by email. The person signs in or creates a customer account. Permissions: view, comment, edit. Only the event owner can submit, accept quotations, cancel or see payments, unless they share the budget. Shared event plan, menu suggestions (accept or decline), comments, shared budget, activity history. Remove a member at any time.

### 14.12 Event Day Live Tracker

Steps: vendor arrived, decoration completed, catering ready, photographer arrived, food service started, event completed. Only steps relevant to the booked services appear. Only the owner or the assigned vendor can update, each with time and optional photo. The owner can correct a mistake, and the correction is logged. Shows "Updated 2 minutes ago", not a claim of live streaming.

---

## 15. Owner panel, workflow, quotations and payments

### 15.1 Owner panel

Group the 30 items so they are usable on a phone. All 30 must exist:

| Group | Items |
|---|---|
| Overview | Dashboard |
| Sales | Enquiries, Quotations, Bookings, Vendor Assignments, Customers |
| Catalogue | Services, Service Categories, Packages, Package Builder, Menu Builder |
| Pricing | Pricing Management, Catering Management, Catering Pricing Manager |
| Vendors | Vendors, Featured Vendors, Commissions & Vendor Costs |
| Money | Payments, Expenses, Partnership Financial Reports, Profit & Loss, Reports |
| Marketing | Gallery, Reviews, Referrals, Notifications |
| System | Settings, Business Profile, Security & Permissions, Backup & Export |

- **ADM-01 Dashboard:** total enquiries, total bookings, confirmed, pending, customers, vendors, revenue, expenses, vendor payments, customer outstanding, vendor outstanding, gross margin, net profit, monthly revenue chart, booking analytics. Add a "Needs attention" list: new enquiries, payments to verify, vendors to approve, expiring quotations, overdue payments, events this week. Every number opens the list behind it and explains its definition.
- **ADM-02 Capabilities:** customers add, edit, view, block; vendors add, edit, approve, reject; services add, edit, delete (archive), activate; categories; packages and customisation rules; menus; food, catering and guest slab pricing; vendor rates; service availability; quotations; booking approval; vendor assignment; payments; expenses; reports; gallery; reviews; notifications; business profile with logo, contact and address.
- **ADM-03 Settings:** quotation validity, default advance percentage, minimum notice, blocked dates, maximum events per day, tax, UPI ID, discounts, service zones, AI limits, notification templates, default timeline.
- **ADM-04 Security & Permissions:** active sessions, two-step login, sign-in history, audit log, and a plain read-only table of what each role can do.
- **ADM-05 Referrals (assumption: the client did not define this):** off by default. Each customer can have a code. A successful referral creates a reward record that the owner approves, given as a discount or payout. Rewards count once, as a discount or a commission, never both.
- **ADM-06 Setup guide:** a checklist for the first login: business profile, rates, dishes, packages, photos, policies, UPI ID.
- **ADM-07** Global search by name, phone, booking number or enquiry number. Bengali translation gaps report.

### 15.2 Booking workflow

One **booking case** holds the whole journey. It is created when an enquiry is submitted, with an enquiry number and a booking ID. The interface calls it an enquiry until it is confirmed.

| From | To | Who and when |
|---|---|---|
| Draft | Enquiry Submitted | Customer submits |
| Enquiry Submitted | Under Review | Owner opens it |
| Under Review | Vendor Quote Requested | Owner asks one or more vendors (optional step) |
| Vendor Quote Requested | Vendor Quote Received | A vendor submits a quotation |
| Under Review, Vendor Quote Received | Quotation Prepared | Owner saves a quotation |
| Quotation Prepared | Quotation Sent | Owner sends it |
| Quotation Sent | Negotiation | Customer asks for changes |
| Negotiation | Quotation Prepared | Owner revises |
| Quotation Sent | Awaiting Advance | Customer accepts; the price snapshot is created |
| Awaiting Advance | Confirmed | Owner verifies enough advance, or overrides with a reason |
| Confirmed | Vendor Assigned | Every service that needs a vendor has an accepted assignment |
| Vendor Assigned | Preparation | Work starts |
| Preparation | In Progress | Event day starts |
| In Progress | Completed | Owner completes, or approves vendor completion |
| Any before Completed | Cancelled | Owner, or owner approving a customer request |
| Cancelled | Refund Pending, then Refunded | Only when money is owed back |

- **WF-01** The state machine is in `core/workflow`. Any other move is rejected with a clear message. The owner can correct a status with a reason.
- **WF-02** Every change stores old status, new status, person, time and note. Customers see a simplified timeline.
- **WF-03** Customers can reject a quotation. The case returns to Negotiation or is closed as Cancelled with the reason "Quotation rejected".
- **WF-04** Quotations expire. An expired one cannot be accepted, but a renewal can be requested.
- **WF-05** Services handled in-house need no vendor.
- **WF-06 Snapshot:** on acceptance, store the full price breakdown, menu, rates, terms and configuration version. It is immutable. Later price changes never affect it. Changes happen only through an accepted change order (IMP-07), which adds a new snapshot.
- **WF-07 Assignment status**, separate for each vendor: requested, accepted, rejected, quote submitted, quote approved or declined, assigned, preparing, in progress, completed, cancelled.
- **WF-08** The owner compares vendor quotations side by side with rating, availability and past work, sets the selling price, and sees margin live. The agreed vendor cost is frozen on the assignment.

### 15.3 Quotations

Contents: business information, customer information, booking ID, event details, service breakdown, catering type, selected menu, total menu items, per plate rate, total food cost, serving charges, decoration cost, photography cost, other service charges, add-ons, discount, applicable taxes, advance amount, due amount, validity, terms and conditions.

- **QT-01** Create (from an enquiry, a package or blank), edit, duplicate, revise, send, export, view revision history.
- **QT-02** Lines start from the engine. The owner can override a selling price with a note. The override is marked in the owner's view only.
- **QT-03** A sent revision is never edited. Changes create the next revision.
- **QT-04** Owner sees cost and margin per line. These never enter the customer version or print page.
- **QT-05** Everything must have a price before sending.
- **QT-06** The customer document is in the customer's language, with a premium printed look.

### 15.4 Payments: cash and UPI

- **PAY-01** Customer payment kinds: advance, partial, final, due. Fields: booking ID, customer name, amount, date, method, UPI reference, transaction reference, status, notes, optional proof image.
- **PAY-02** Status: awaiting verification, verified, rejected, void. **Only verified payments count in any total.**
- **PAY-03** Pay by UPI: show the owner's UPI ID, a standard `upi://pay` QR code and an "Open UPI app" button on phones. Then a form for the reference number and screenshot. Text: "Your payment will be confirmed after we verify it."
- **PAY-04** The owner enters cash and UPI payments, verifies or rejects submissions, and issues receipts. Warn on a repeated UPI reference.
- **PAY-05** Receipts only for verified payments, with a running number, in the customer's language.
- **PAY-06** Refunds: reason, method, reference, and one of three kinds: cancellation, price reduction, overpayment returned (section 16.2).
- **PAY-07** Vendor payments: advance, partial, final, pending due, history. Never recorded as an expense.
- **PAY-08** Financial records are never deleted. A mistake is voided with a reason and stays visible.
- **PAY-09** Overpayment and paying a vendor more than agreed need confirmation.

---

## 16. Expenses, accounting and partnership

### 16.1 Expenses

- **EXP-01** Categories: Catering, Decoration, Lighting, Photography, Transport, Staff, Equipment, Marketing, Operational, Other.
- **EXP-02** Fields: category, description, amount, date, booking ID (optional), payment status, payment method, notes, optional bill photo.
- **EXP-03** Date-wise and category-wise reports.
- **EXP-04** If an expense looks like a vendor's cost already recorded on the same booking, warn about double counting.

### 16.2 Definitions

These live in `core/finance` as pure functions. Every screen and report uses them. Show each definition in a help tip.

| Term | Definition |
|---|---|
| Gross price | Selling price before discount, including tax if enabled |
| Agreed price | Gross price − discount. From the current accepted snapshot |
| Received | Verified customer payments |
| Customer outstanding | (Agreed price − price reduction refunds) − (received − all refunds paid). For a cancelled booking, replace agreed price with the cancellation charge. A negative value means money is owed to the customer |
| Vendor outstanding | Agreed vendor cost − vendor payments |
| Revenue | Agreed price excluding tax − price reduction refunds. For a cancelled booking: the cancellation charge kept |
| Gross margin | Revenue − agreed vendor cost |
| Net profit | Gross price − discounts − price reduction refunds − tax − agreed vendor cost − commissions payable + commissions receivable − expenses |

- **Which period:** profit reports count a booking in the month of its **event date**, once completed. Expenses count on their own date. Offer a second view, "Include confirmed upcoming bookings", clearly labelled as a projection.
- For any booking, including a cancelled one, net profit equals: revenue − vendor cost − commissions payable + commissions receivable − expenses. Use this as a cross-check. On a cancelled booking, vendor cost is only what is still owed or was kept by vendors.
- **Cash flow** is separate: actual money in and out by payment date.
- Cancellation and overpayment refunds do not reduce profit, because that money was never revenue.
- Tax collected is not revenue.

**Required test:** gross ₹2,00,000, discount ₹10,000, agreed ₹1,90,000. Advance 50,000 and partial 60,000 received: customer due **₹80,000**. Final 80,000: due **₹0**. Vendor cost 1,20,000, paid 70,000: vendor due **₹50,000**. Gross margin **₹70,000**. Then add expenses 8,000, commission payable 5,000 and a price reduction refund of 3,000 that has been paid: net profit **₹54,000**, gross margin ₹67,000, customer due still ₹0.
**Tax test:** agreed ₹1,18,000 including ₹18,000 tax, vendor cost ₹70,000: revenue ₹1,00,000, margin **₹30,000**.
**Cancellation test:** received ₹30,000, cancellation charge ₹10,000: refund due **₹20,000**, revenue ₹10,000.

### 16.3 Financial features

- **FIN-01** Central dashboard: total revenue, total expenses, vendor costs, vendor payments, customer due, vendor due, gross margin, net profit.
- **FIN-02** Reports: date-wise, monthly, booking-wise, service-wise, cash flow, profit and loss. Filter by date range, export CSV, print.
- **FIN-03 Commissions:** payable or receivable, person or vendor, booking, fixed or percentage with the base stated, due and paid status. No default rate.

### 16.4 Partnership accounts

Visible to the owner only.

- **PTR-01** Partners as records: name, contact, joining date, active or not. No login.
- **PTR-02** Contributions, withdrawals, partnership expenses, profit distribution, settlement, financial history.
- **PTR-03** Profit shares follow the real agreement. **No default percentage.** Shares have a start date and must total 100% before a distribution can be made. Old distributions keep the shares used then.
- **PTR-04** A distribution shows the period's net profit, the amount to distribute and each partner's share, then waits for confirmation. Warn if it exceeds undistributed profit.
- **PTR-05** Partner money is a separate ledger. Contributions are not revenue. Withdrawals and distributions are not expenses. **Vendor payments can never appear here**, and nothing here changes net profit. Partnership expenses paid personally by a partner are recorded once as a business expense and credited to that partner.
- **PTR-06** Test: with net profit ₹54,000 and test shares 60/40, distributing ₹40,000 gives ₹24,000 and ₹16,000. Net profit stays ₹54,000.

---

## 17. Notifications and communication

### 17.1 Events

| Who | Notifications |
|---|---|
| Customer | Enquiry submitted; quotation ready; quotation revised; booking confirmed; advance received; due payment reminder; vendor assigned; event progress update; event reminder; food tasting reminder; event completed; review request |
| Vendor | New assignment; assignment accepted; assignment rejected; booking confirmed; event reminder; payment update |
| Owner | New customer; new enquiry; new booking; vendor response; payment received (to verify); pending payment; booking cancellation; new review; new vendor registration |

### 17.2 Channels

- **In-app:** all of the above, stored, with read and unread state, linking to the right page, in the recipient's language.
- **Email:** OTP, enquiry submitted, quotation ready or revised, booking confirmed, payment verified, reminders, new assignment, and the owner's new enquiry and payment alerts. Bilingual branded templates.
- Email runs through an interface. **SMTP is the default** because it works without owning a domain. Resend needs a verified domain. A failed email never breaks the action that caused it. It is logged and can be resent.
- The owner can switch types on or off and edit wording.

### 17.3 WhatsApp

No official API. Provide click-to-chat, sharing of booking information, quotation sharing (secure link), payment reminders and a **Copy message** button as fallback. After tapping, the status is "Opened in WhatsApp". Never "Sent" or "Delivered".

### 17.4 Live updates and scheduled work

- Poll every 30 seconds for notifications and every 15 seconds on the event-day tracker. Stop when the tab is hidden. Use a light endpoint that returns only what changed.
- The daily job sends due, event and tasting reminders, expires quotations and requests reviews. It is safe to run twice: each reminder has a unique key. Overdue and expired states are also calculated when read, so a missed job never shows a wrong status.

---

## 18. Gallery, reviews and documents

### 18.1 Gallery

- **GAL-01** Event images, event videos, catering photos, decoration photos, photography samples, theme collections.
- **GAL-02** Tags: event type, services, theme, budget range, guest range, event date, featured, consent, linked booking.
- **GAL-03** Admin bulk upload, bulk tagging, ordering, publish and unpublish. Videos can be uploaded (with a size limit) or linked from YouTube.
- **GAL-04** Publishing needs the consent flag and a confirmation that the photo is from a real event of this business.

### 18.2 Reviews

- **REV-01** Only the customer of a completed booking can review, once per booking.
- **REV-02** The owner approves, hides or features reviews and can reply publicly. The owner **cannot edit** a review's text or rating. Low ratings can be hidden only with a recorded reason.
- **REV-03** A testimonial received outside the app can be added with the person's name, date and permission, and is labelled "Shared with us directly". It does not count in the average rating.
- **REV-04** Show an average only when there are at least 3 approved reviews.

### 18.3 Documents and Bengali text

- Quotation, receipt, menu card and invitation are HTML pages under `/print` with print styles, so the browser shapes Bengali correctly. "Download PDF" opens the print dialog with short guidance.
- Image export is made in the browser from the rendered page after fonts load. For cards, a PDF may be made by placing that image in a PDF.
- **Do not draw Bengali text with a PDF library.** Test with: `ক্ষ জ্ঞ ষ্ণ ন্দ্র র্ক স্ত্রী শ্রীশ্রী প্রজাপতয়ে নমঃ অন্নপ্রাশন`.
- Print pages check access exactly like normal pages. Shared links use random tokens that expire and can be revoked.

---

## 19. Data, security and quality

### 19.1 Data entities

Every entity the client listed must exist. Use a separate collection or an embedded document as shown. Refine in `docs/DATA-MODEL.md` with fields, indexes and size estimates.

| Client's entity | Storage |
|---|---|
| Businesses; Users; Partners; Customers; Vendors | Collections. User holds sign-in and role. Customer and Vendor are profiles linked to a user. A customer added by the owner may have no user yet |
| Roles | Fixed in code: `customer`, `vendor`, `owner`, with a permission map |
| Service Categories; Service Subcategories; Services | Collections (subcategories use `parentId`) |
| Service Pricing Rules; Vendor Rate Cards; Vendor Availability | Collections |
| Packages; Package Services; Package Pricing Rules | `packages`, with services and rules embedded |
| Menu Templates; Menu Categories; Menu Items | Collections |
| Catering Types; Catering Pricing Slabs | Catering configuration, versioned |
| Catering Menu Selections; Event Selections | Embedded in the event, and copied into enquiry, quotation and booking |
| Events; Event Guests; Event Tasks; Event Activity Logs; Family Collaborators | Collections |
| Enquiries; Quotations; Quotation Revisions; Bookings | Collections (each revision is its own document) |
| Booking Services | Embedded in the booking |
| Payments; Vendor Assignments; Expenses; Commissions | Collections. Vendor payments have their own collection |
| Partner Contributions; Partner Withdrawals; Profit Distributions | One partner ledger collection with an entry type, plus distributions |
| Gallery Items; Reviews; Notifications; Referrals | Collections |

Also needed: status history, audit logs, counters, idempotency keys, rate limits, share links, saved designs (menu cards, invitations, AI concepts), tasting requests, discounts, service zones, site content, contact messages, email log.

Common fields: `businessId`, `createdAt`, `updatedAt`, `createdBy`, `version`, `archivedAt`. Expiring data uses TTL indexes. Keep audit logs small: store changed fields, not whole documents.

### 19.2 Security

- **SEC-01** Every page, action and route checks session, role **and ownership** on the server. Hiding a button is not protection. Do not rely on `proxy.ts` alone.
- **SEC-02** Guessing another record's ID returns "Not found".
- **SEC-03** Forbidden-field tests: collect every customer, vendor and public response and rendered page in tests, and fail if any contain keys or known test values for internal cost, vendor rate, margin, profit, commission or partner data.
- **SEC-04** Rate limits, stored in MongoDB, on sign-in, OTP, registration, contact, enquiry, RSVP, uploads and AI. OTP codes expire in 10 minutes, allow 5 attempts, and are stored hashed.
- **SEC-05** Sign-up and password reset never reveal whether an email exists.
- **SEC-06** Secure cookies, CSRF protection, security headers and a Content Security Policy that still allows Cloudinary and the map embed.
- **SEC-07** Validate upload type and size on the server when signing. Private files use expiring links.
- **SEC-08** Clean user text. Prevent query injection. Protect CSV exports against formula injection.
- **SEC-09** Audit log for sign-ins, price changes, status corrections, payments, voids, refunds, approvals, blocks, exports and settings.
- **SEC-10** `pnpm owner:create` asks for email and password in the terminal. It refuses a second owner. `pnpm owner:reset` recovers access.
- **SEC-11** Blocked users are signed out at once.
- **SEC-12** Consent checkbox linked to the privacy policy at registration. Account deletion removes personal details but keeps required financial records.

### 19.3 Backup and safe deletion

- Records are archived, not deleted. Only unsent drafts can be permanently deleted.
- Admin export: each module as CSV and a full JSON backup. Scripts: `pnpm backup` and `pnpm restore`. **Test the restore** into an empty database.
- `docs/SETUP.md` explains how to turn on Atlas snapshots if the free plan still offers them.

### 19.4 Errors

Test and handle: empty form, invalid phone, invalid date, negative quantity, zero quantity, missing price, failed save, duplicate submit, deleted service, unavailable vendor, unauthorised access, lost connection, expired session during a long form, two people editing.

Messages are friendly, in the user's language, and say what to do next. **Keep what the user typed.** An expired session returns the person to the same step with their data intact.

### 19.5 Languages

- No visible text is hard-coded in public, customer or vendor areas. A test fails if English and Bengali files have different keys.
- Bengali must read naturally, in the polite আপনি form. Common words people actually use, such as "বুকিং" and "মেনু", are better than heavy literary ones.
- Catalogue content has English and Bengali fields. If Bengali is missing, show English.
- Emails, notifications and documents follow the recipient's language.

---

## 20. Test plan

### Catering
All four types; 8, 10, 14 and 18 items; add, remove and replace; premium; guest count change; add counter, staff and utensils; change type; save, reopen, quotation. Check per plate rate and total each time.

### Packages
Create the Catering Base Package; 10 to 14 items; new slab applied; guest change; add serving options; add and remove service; save and reopen; original template unchanged.

### Build My Own Event
50, 100, 300, 500 and 800 guests; multiple services; over budget; alternative suggestions.

### Finance
Advance, partial, final, vendor payment, refund, expense, commission, gross profit, net profit, customer due, vendor due, partner contribution, partner withdrawal, profit distribution.

### Roles
Customer cannot see internal cost. Vendor cannot see another vendor's data or business profit. Only the owner can use the admin panel. Pending and suspended vendors have no access.

### Errors
Everything in section 19.4.

### Full journeys in Playwright
1. Customer registers, builds an 800-guest wedding, submits. Owner requests two vendor quotations, compares, sends a quotation. Customer asks for a change. Owner revises. Customer accepts, pays an advance by UPI. Owner verifies. Vendor assigned, updates progress, completes. Customer pays the balance and reviews. Owner sees correct profit.
2. Customer books only the Catering Base Package, in Bengali, on a 360 px phone.
3. Confirmed booking, guest count change, change order, new snapshot, old one intact.
4. Cancellation with a partial refund.
5. Owner changes a rate. Existing quotation and confirmed booking stay the same. New estimate uses the new rate.

---

## 21. Out of scope

Do not build: a payment gateway, WhatsApp API, SMS OTP, partner login, other business registration, public marketplace, native mobile apps, AI image generation. Keep the interfaces clean so gateway, SMS and WhatsApp providers can be added later.

---

## 22. Assumptions to confirm with the client

List these in `docs/DECISIONS.md` and remind the user at the end of Phases 4, 7 and 8.

1. Food + Serving rate already includes serving, unless the owner chooses separate charging.
2. Premium dishes add a surcharge per plate on top of the slab rate.
3. Water, papad and paan masala count toward the slab unless the owner switches them off.
4. Only one automatic discount applies at a time.
5. A booking counts as revenue in the month of its event, after completion.
6. Referral and commission rules, as described in ADM-05 and FIN-03.
7. GST is off until the owner turns it on.

---

## 23. Phases

Each phase leaves a working, deployable application. Unfinished areas are not linked. Phase numbers are fixed.

The client's development order is kept, with two exceptions. The admin screens for each module are built with that module, so it can be tested straight away. Bengali, responsive layout and testing are part of **every** phase, with a final full pass in Phase 10.

### Phase 1: Plan, foundation and brand

**Read:** all of this file, once.

**1A. Plan the whole application.** Write no application code yet. Create:

- `docs/ARCHITECTURE.md`: structure, layers, full route map for all four areas, main data flows, caching, error handling.
- `docs/DATA-MODEL.md`: every collection with fields, relations, indexes.
- `docs/DESIGN-SYSTEM.md`: design direction, tokens, type, motion, component list, text sketches of the landing page, customer dashboard, menu builder and admin layout.
- `docs/COVERAGE.md`: one row for every ID and every numbered feature in this file, each assigned to a phase. Nothing may be unassigned.
- `docs/DECISIONS.md`, `docs/PROGRESS.md`, and an outline `docs/phases/phase-N.md` for all 10 phases.
- `CLAUDE.md` and the `/phase` skill from Appendix A.

**STOP.** Show a short summary and wait for the user's approval. This is the only planned approval stop in the project.

**1B. Foundation.** Install skills (3.2). Create the project, pinned dependencies, linting, tests, environment validation, database connection with caching for serverless, base model helpers, money, dates, IDs, errors, audit, transaction helper, translation setup, storage and email interfaces, `/assets` folders and README, Dockerfile, `.env.example`, `docs/SETUP.md`.

**1C. Brand and design system.** Logo options, tokens, fonts, restyled base components (buttons, inputs, selects, date and time pickers, dialogs, drawers, tables that become cards, tabs, toasts, steppers, price display, empty, loading and error states), motion helpers, alpona ornament set, and a component gallery page available in development.

**Accept when:** the app runs from a clean clone by following `docs/SETUP.md`; the component gallery works in both languages at 320 to 1440 px; money, date and ID tests pass; a transaction test passes on a memory replica set.

### Phase 2: Accounts, roles and shells

**Read:** 1, 3.5, 4, 5.4 to 5.8, 6, 12 (CUS-01 to 03), 13 (VEN-01, 02), 15.1, 17.2, 19.2, 19.4.

Better Auth with email OTP and password; customer and vendor registration; forgot password; owner scripts; two-step login; permission checks; session management; rate limits; layouts and navigation for customer, vendor and admin; customer profile and addresses; vendor profile, documents and approval; admin customer and vendor management; Business Profile; settings base; signed uploads; notification base with in-app list and email; audit log screen.

**Accept when:** all three roles can sign in and out; every cross-role and cross-owner access attempt is refused in tests; a pending vendor sees only the waiting screen; password reset works; no second owner can be created.

### Phase 3: Public website

**Read:** 0.4, 5, 6, 7, 8.1 (SRV-01, 02), 14.8, 18.1, 18.2 (REV-03, 04), 19.5. Use the design and animation skills.

Landing page with 3D hero and all sections; every public page; site content, team, FAQ, service area and policy management; categories and basic services; asset import; gallery with admin management; themes; contact and quick quote saved for the owner; map; WhatsApp; search engine setup. "Build your plate" shows counts now and connects to prices in Phase 5. Sections that need later data stay hidden until it exists.

**Accept when:** targets in 5.7 are met and the measured results are recorded; reduced motion, no-WebGL and data-saver versions are checked with screenshots; imported photos have no GPS data; no invented content appears; both languages are complete.

Before finishing, take screenshots at 390 and 1440 px, look at them critically against section 5, and improve the weakest three things.

### Phase 4: Catalogue and pricing engine

**Read:** 2, 4.3, 8.1 to 8.3, 9, 19.1, 22.

Build the engine **test-first** with the cases in 9.7. Then: service management with all pricing types; food catalogue; menu templates and the sample menu; slab editor; rate grid; catering type configuration; components; zones; discounts; tax setting; versions; test calculator for the owner.

**Accept when:** all cases in 9.7 pass exactly; the browser configuration contains no cost fields; empty rates show "Price on Request"; saving a new rate creates a version and leaves the old one readable.

### Phase 5: Menu builder and packages

**Read:** 8.3, 8.4, 9, 10, 18.3, 20 (Catering, Packages). Use the design and animation skills.

Customer menu builder; saved and shared menus; independent catering booking draft; admin package builder and rules; Catering Base Package; package pages; package customiser with live difference pricing; connect "Build your plate" on the landing page.

**Accept when:** cases 12 and 13 work through the interface; the template is unchanged after customising; save and reopen gives the same price; dragging and tapping both work on a phone; the full catering and package lists in section 20 pass.

### Phase 6: Event builder and customer panel

**Read:** 11, 12, 14.2, 15.2 (first two rows), 17.1, 19.4, 20 (Build My Own Event). Use the design skill.

Ten-step wizard with autosave; guest draft that survives sign-up; Budget Planner; Budget Optimizer; single-service booking; enquiry submission with numbers and frozen copy; customer dashboard; bookings list; saved items; admin enquiry inbox.

**Accept when:** 50, 100, 300, 500 and 800 guest tests pass; a double tap creates one enquiry; losing the connection or session loses no data; every optimizer saving equals the engine's difference.

### Phase 7: Quotations, bookings and vendor panel

**Read:** 2 (IMP-07, 09, 12), 13, 15.2, 15.3, 17, 18.3, 19.2, 22.

State machine; enquiry review; vendor quotation requests and comparison; quotation builder, revisions, sending, print page; customer review, change request, accept and reject; snapshots; change orders; assignments; complete vendor panel; progress updates; cancellation request; blocked dates and capacity; notifications for every step; daily job.

At the end of this phase an advance is confirmed through a simple owner "record verified payment" form that Phase 8 expands. Do not create a temporary fake payment.

**Accept when:** journey 1 passes up to vendor completion; every illegal status move is refused; changing rates does not alter an accepted quotation; vendor responses pass the forbidden-field test; Bengali quotation prints correctly.

### Phase 8: Payments, expenses and accounts

**Read:** 2 (IMP-05, 06, 08), 15.1 (dashboard), 15.4, 16, 20 (Finance), 22.

`core/finance` test-first; customer payments with UPI QR and verification; receipts; refunds; cancellation settlement; vendor payments; expenses; commissions; partnership ledger and distributions; financial dashboard; all reports; profit and loss; cash flow; admin dashboard with real figures; referrals.

**Accept when:** every example in 16.2 and 16.4 passes exactly; all reports agree with each other for the same period; an unverified payment changes nothing; journeys 3 and 4 pass.

### Phase 9: Customer attraction features

**Read:** 3.3, 14, 17.3, 17.4, 18.2, 18.3, 19.2. Use the design and animation skills.

AI Design Studio and manual planner; Digital Menu Designer; Invitation Maker; Guest Management and RSVP; planning timeline; food tasting; vendor comparison and featured vendors; family collaboration; live tracker; review submission and moderation. Confirm that features from earlier phases (Budget Optimizer, gallery, themes) are complete, so all 12 are done.

**Accept when:** all 12 work end to end; removing the AI key shows the manual planner with no AI wording; AI replies with unknown services or prices are rejected in tests; Bengali conjuncts are correct in exported images; a family member with view access cannot edit by calling the server directly.

### Phase 10: Hardening, full testing and launch

**Read:** 0.3, 0.4, 5.6 to 5.8, 18, 19, 20, 22, and `docs/COVERAGE.md`.

1. Go through **every row** in `docs/COVERAGE.md` and prove it works in the running app. Build anything missing.
2. Click every button and link in every area, automatically where possible. Fix dead ones.
3. Run all five journeys and all lists in section 20.
4. Security review against 19.2. Accessibility review. Dependency audit.
5. Review every screen in Bengali for language quality and overflow at 320 px.
6. Performance pass on public and customer pages, and on database queries with realistic data volume.
7. Backup, export and tested restore.
8. Production check: no demo data, no console email, no local storage. Add `pnpm check:production`.
9. Finish `docs/SETUP.md` and write `docs/OWNER-GUIDE.md`: a simple guide for the owner to daily tasks.
10. Deploy guide for Vercel and for Docker. Test the Docker image.

**Accept when:** the coverage table has no gaps, or each remaining gap is named to the user with its reason; all gates pass; a fresh production-like setup works by following the written steps only.

---

## Appendix A: files to create in Phase 1

### `CLAUDE.md`

```markdown
# SD Mocktail & Event Management

One Next.js app: public website, customer panel, vendor panel, owner panel.
Full spec: requirements.md. Do not load all of it every session; use the section list in each phase.

## When the user says "Phase N" or runs /phase N
Follow requirements.md section 0.1 exactly. The phase number is all the context the user will give.
Start with docs/PROGRESS.md and docs/DECISIONS.md. Resume unfinished work; never restart it.

## Rules that always apply
- Prices are calculated only in src/core/pricing. Accounting only in src/core/finance.
- Money is integer paise. Missing price = "Price on Request", never 0, never a guess.
- The server recalculates every price. Never trust an amount from the browser.
- Return DTOs only. Customers and vendors never receive cost, margin, profit, commission or partner data.
- Check session, role and ownership on the server, every time.
- No fake payments, AI, reviews, photos, delivery status or saved status. No dead buttons.
- Public, customer and vendor text goes through translations, in English and Bengali.
- Never split Bengali text into characters. Never draw Bengali with a PDF library.
- TypeScript 6.0.x and mongodb driver 7.x. Do not upgrade to TypeScript 7 or driver 8.
- No Vercel-only services. No runtime writes to local disk in production.
- Three.js only on public pages, lazy loaded. Respect reduced motion.
- Archive, do not delete. Void financial records, never edit or remove them.

## Before saying anything is done
Run pnpm lint, pnpm typecheck, pnpm test and pnpm build, and look at the screens you changed.
Update docs/PROGRESS.md and docs/COVERAGE.md after each task, then commit.
```

### `.claude/skills/phase/SKILL.md`

```markdown
---
name: phase
description: Build or resume one phase of the SD Mocktail project. Use when the user says "Phase N", "start phase N" or "continue phase N".
argument-hint: "[phase number]"
---

Build phase $ARGUMENTS of this project.

1. Read CLAUDE.md, docs/PROGRESS.md and docs/DECISIONS.md.
2. In requirements.md, read section 0.1, section 0.3 and the entry for phase $ARGUMENTS in section 23.
3. Read only the sections that phase lists, plus docs/ARCHITECTURE.md.
4. Follow the session protocol in section 0.1 to the end, including the phase gate.

If no number was given, read docs/PROGRESS.md and continue the phase in progress, or tell the user the next one.
```

### `docs/PROGRESS.md` layout

```markdown
# Progress

| Phase | Name | Status | Date | Commit |
|---|---|---|---|---|
| 1 | Plan, foundation and brand | NOT STARTED | | |

## Current phase
Phase: 1
Done:
Next step:
Blocked by:

## Known gaps
| Item | Reason | Planned phase |
|---|---|---|

## Waiting for the user
(photos, account keys, logo choice, client answers)
```

---

## Appendix B: where each part of the client's document is covered

| Client section | This file | Phase |
|---|---|---|
| 1 Purpose and access | 1 | 2 |
| 2 Public website | 5.5, 7 | 3 |
| 3 Customer panel | 12 | 2, 6 |
| 4 Services | 8.1 | 3, 4 |
| 5 Catering, food, menu builder, pricing | 8.2 to 8.4, 9 | 4, 5 |
| 6 Packages | 9.6, 10 | 5 |
| 7 Build My Own Event | 11 | 6 |
| 8 Twelve attraction features | 14 | 3, 6, 9 |
| 9 Customer account and bookings | 12 | 6, 7, 8 |
| 10 Vendor panel | 13 | 2, 7, 8 |
| 11 Owner panel | 15.1 | 2 to 8 |
| 12 Booking workflow | 15.2 | 6, 7 |
| 13 Quotations | 15.3 | 7 |
| 14 Payments | 15.4 | 8 |
| 15 Expenses | 16.1 | 8 |
| 16 Finance and partnership | 16.2 to 16.4 | 8 |
| 17 Notifications and WhatsApp | 17 | 2, 7, 9 |
| 18 Gallery and reviews | 18.1, 18.2 | 3, 9 |
| 19 Future expansion | 4.5 | 1 |
| 20 Database and backend | 4, 19.1 to 19.3 | 1, 10 |
| 21 Design, responsive, languages | 5, 19.5 | 1, 3, 10 |
| 22 Testing | 9.7, 20 | every phase, 10 |
| 23 Final instructions | 0.3, 0.4, 23 | every phase |

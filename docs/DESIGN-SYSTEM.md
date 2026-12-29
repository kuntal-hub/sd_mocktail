# Design system

Brief (requirements §5): a high-end hospitality brand, not a software template, built around **a crafted drink and a Bengali celebration**. Two motifs: **the pour** (liquid gold and deep green, glass, light through a drink) and **alpona** (original line ornament inspired by Bengali floor art). Use the design and animation skills (`.claude/skills`) whenever a phase builds public or customer-facing UI.

---

## 1. Direction

### 1.1 The idea: inside the glass, above the surface

The public site is organised as a drink seen from inside:

- **Forest surfaces are "inside the glass".** Deep green, light passing through, gold catching the edges. The hero, What we do, Celebrations, the final call to action and the footer live here.
- **Ivory surfaces are "above the surface": the celebration hall.** Calm, generous, where the content is read: the thali, packages, gallery, reviews.
- The camera flies down to the stage, passes each service, and the page **surfaces on ivory** (§5.5). Every forest-to-ivory change uses the same **meniscus edge**: a soft curved horizon with a fine gold alpona line along it. The transition between surfaces is the brand's signature.

### 1.2 The one memorable thing

Spend the boldness on **the stage** (D-319): a round, turning stage with an alpona floor, a mandap in the middle and one object for each service. Beside it, one continuous gold line reappears through the page. It becomes the meniscus edge, the alpona frame on featured images, and the line that draws itself through the booking steps. Everything around it stays quiet: flat surfaces, disciplined type, no decorative gradients, no floating glass cards.

### 1.3 Alpona as structure, not wallpaper

Alpona ornament marks **meaning**: section transitions, a frame around the single featured image of a section, the corner of an empty state, a confirmation moment. It is never a background pattern behind text and never repeated on every card. All paths are drawn originally for this project (§5.1).

### 1.4 A typographic device from Bengali script

Bengali letters hang from a horizontal headline bar, the **matra**. Public section headings carry a fine gold rule that continues the matra line to the right of the heading (in English it sits at cap height). It ties the type to the script and doubles as the pour line. Used on public `h2` only; never in panels.

### 1.5 Intensity by area (§5.6)

| Area | Character | Motion |
|---|---|---|
| Public site | Expressive: forest and ivory surfaces, alpona, 3D hero, scroll scenes | Rich but interruptible; one orchestrated moment per section at most |
| Builders | Focused: ivory, white work surfaces, live price panel | Responsive to actions only (dish lands on the plate, price counts) |
| Customer panel | Calm: ivory background, white panels, forest header band | Minimal: fades, progress, counters |
| Vendor and owner panels | Quick and minimal: dense, white and ivory, forest navigation | Almost none: 120 ms state changes only |

### 1.6 Review against generic defaults (done in Phase 1A)

| First idea | Why it was generic | Revised to |
|---|---|---|
| Ivory-dominant pages with a serif display and green accents | Reads as the common "cream background + serif" look | Forest is the dominant brand surface on the public site; ivory is the reading surface inside it. Gold appears as line, not fill |
| Three equal service cards with icons | The identical three-column icon grid §5.1 forbids | A typographic index of the 12 categories, with image and summary revealed on hover or focus (§5.5 item 2) |
| "01 / 02 / 03" section labels and all-caps eyebrows above headings | Template chrome; Bengali has no capital letters, so caps labels would differ between languages | No eyebrows, no all-caps. Numbers only where the content is a real sequence: booking process and wizard steps |
| Gold gradient buttons | Decorative gradient wash | Flat gold pill on forest; flat forest pill on ivory |
| One radius on everything, soft grey shadow under every card | The "SaaS card kit" | Radius by role (§3.4); borders instead of shadows; shadows only on floating layers |
| Arrows appended to every link and button | Template tell | Plain verbs: "Get a Quote", "Build Your Event", "Continue in Menu Builder" |

---

## 2. Colour

### 2.1 Brand tokens (from the client document, §5.3)

| Token | Hex | Use |
|---|---|---|
| `forest` | `#123D32` | Main brand surface; text on ivory (11.4:1) |
| `emerald` | `#174B3B` | Raised dark surfaces (cards and sheets on forest) |
| `gold` | `#D6B36A` | Ornament, large accents, text on forest (6.0:1), main button on dark |
| `gold-ink` | `#7A5C1E` | Gold-toned **text on light** (5.9:1 on ivory) |
| `ivory` | `#FAF8F2` | Main light background |
| `white` | `#FFFFFF` | Cards, inputs, panels |
| `charcoal` | `#22282A` | Body text on light |

**Rule:** `gold` on `ivory` or `white` is 1.9:1. Never use it for text or meaningful icons on a light background. Decorative ornament lines on light use `gold` only when they carry no meaning; otherwise use `gold-ink`. A lint check in Phase 1C flags `text-gold` inside light-surface components.

### 2.2 Supporting tokens (added for accessibility; contrast computed in Phase 1A, verified by a token test in Phase 1C)

| Token | Hex | Contrast | Use |
|---|---|---|---|
| `charcoal-muted` | `#5B6366` | 5.8:1 on ivory | Secondary text, help text |
| `line` | `#123D32` at 12% | (non-text) | Borders, dividers |
| `ivory-deep` | `#F1EDE2` | (surface) | Alternate light band, table stripes |
| `success` | `#2F6E3B` | 5.8:1 on ivory, 5.3:1 on `success-bg` | Verified, accepted, saved |
| `success-bg` | `#E6F2E8` | | Success surfaces |
| `warning` | `#8A5A00` | 5.6:1 on ivory, 5.9:1 on white | Awaiting verification, close to budget |
| `warning-bg` | `#FBF1DC` | | |
| `danger` | `#A3312A` | 6.5:1 on ivory | Errors, rejected, over budget |
| `danger-bg` | `#F8E5E3` | | |
| `info` | `#1F5A80` | 7.0:1 on ivory | Informational notes, "Price on Request" tag |
| `info-bg` | `#E4EEF5` | | |
| On forest: `ivory` text | | 11.4:1 | Body text on dark |
| On forest: `gold` text | | 6.0:1 | Headings, accents on dark |
| On emerald: `gold` text | | 5.0:1 | Text on raised dark surfaces |

Status is never shown by colour alone: every status pill has a label and an icon.

### 2.3 Usage by surface

| Surface | Background | Text | Accent | Primary button |
|---|---|---|---|---|
| Public dark | `forest` | `ivory` | `gold` | `gold` fill, `forest` text |
| Public light | `ivory` | `charcoal` | `gold-ink` | `forest` fill, `ivory` text |
| Panels | `ivory` page, `white` panels | `charcoal` | `forest` | `forest` fill |
| Admin sidebar | `forest` | `ivory` | `gold` (active item marker) | n/a |

---

## 3. Type, spacing, shape

### 3.1 Families (§5.4)

| Role | Family | Notes |
|---|---|---|
| Display | **Tiro Bangla** (400, italic) | Covers Bengali and Latin in one design. Headlines, section titles, the category index, wordmark |
| Interface and body | **Anek Bangla** (variable weight and width) | Bengali and Latin. Body, forms, tables, buttons |
| Figures | Anek Bangla `tnum` if supported; otherwise a companion with tabular lining figures chosen in Phase 1C and recorded as a decision | Prices, totals, tables |

Self-hosted through `next/font/local` with our own cuts of both fonts in `src/fonts` (D-240, D-247): basic Latin, the rest of Latin, and Bengali in files of their own; Anek in weights 400 to 500 and 600. Only basic Latin is preloaded. `font-display: swap`, with fallbacks of matched size, in Bengali as well (D-246), so nothing jumps.

### 3.2 Scale (rem; 1rem = 16px)

| Token | Size | English line height | Bengali line height | Use |
|---|---|---|---|---|
| `text-hero` | `clamp(3rem, 8vw, 6.5rem)` | 1.02 | 1.3 | Hero headline only |
| `text-display` | `clamp(2.25rem, 5vw, 4rem)` | 1.08 | 1.35 | Public `h1` |
| `text-h2` | `clamp(1.75rem, 3.2vw, 2.75rem)` | 1.12 | 1.35 | Section headings (matra rule) |
| `text-h3` | `1.5rem` | 1.2 | 1.4 | Card and panel headings |
| `text-h4` | `1.25rem` | 1.3 | 1.45 | Sub-headings |
| `text-lead` | `1.125rem` | 1.55 | 1.75 | Intro paragraphs |
| `text-body` | `1rem` | 1.55 | 1.7 | Body |
| `text-small` | `0.875rem` | 1.5 | 1.65 | Help text, table cells in panels |
| `text-caption` | `0.8125rem` | 1.45 | 1.6 | Captions, legal |

Rules:
- `:lang(bn)` switches line heights automatically. **No negative letter spacing anywhere** (one rule for both scripts).
- Body measure 60–72 characters (`max-w-[68ch]`); Bengali allows the same `ch` width because glyphs are wider.
- Never single-line truncate important text; never fixed-width buttons; allow 40% longer Bengali.
- Headings are sentence case. No all-caps labels.
- Never split Bengali into characters for animation. Word or line splitting only, and only with `Intl.Segmenter` word granularity.

### 3.3 Spacing and layout

- 4 px base: `1=4, 2=8, 3=12, 4=16, 6=24, 8=32, 12=48, 16=64, 24=96, 32=128`.
- Public grid: 12 columns, max content width 1280 px, gutters 24 px (16 px under 768). Content is **left-aligned**; asymmetric splits (5/7, 4/8) are the default. Centring is reserved for the final call to action and empty states.
- Panels: sidebar 264 px (desktop), content max 1200 px, 16–24 px padding; bottom navigation under 1024 px.
- Section rhythm on public pages: 96–128 px vertical on desktop, 64 px on mobile.
- Shape, not only width (D-326), three variants in `globals.css`: `side` (wider than high, a phone on its side included: words beside the picture), `roomy` (`side` with space for a long list), `low` (a small phone, or one on its side: smaller titles, shorter pictures).
- Checked at 320 × 568, 844 × 390 and 1024 × 1366 besides the three usual sizes (`e2e/site/shapes.spec.ts`).

### 3.4 Shape (radius by role, not one radius everywhere)

| Token | Value | Use |
|---|---|---|
| `radius-crisp` | 4px | Inputs, table cells, tags, status pills |
| `radius-panel` | 16px | Panels, cards, dialogs, sheets (top corners only for sheets) |
| `radius-pill` | 999px | Primary and secondary buttons, segmented controls |
| `radius-arch` | `999px 999px 16px 16px` | Featured photo frames on public pages (arched top: Bengali temple arch and the profile of a glass). One per section at most |

### 3.5 Elevation, borders, focus

- Default separation is a 1 px `line` border. No shadow under ordinary cards.
- Floating layers only (popovers, drawers, dialogs, sticky price bar): `0 1px 0 rgb(18 61 50 / 0.06), 0 12px 32px -16px rgb(18 61 50 / 0.35)`.
- Focus: 2 px outline + 2 px offset, `forest` on light, `gold` on dark. Always visible on keyboard focus (`:focus-visible`).
- Touch targets ≥ 44 × 44 px (§5.7).

---

## 4. Brand assets

### 4.1 Logo (Phase 1C, §5.2)

No logo exists. Three original options on `/admin/brand-preview`; **option 3 (Rim mark) was chosen by the user on 2026-12-24** (D-090) and is used everywhere.

| Option | Concept |
|---|---|
| 1. The Pour | A single gold stroke falls as a pour and curls into an **S**; the **D** is the profile of a tumbler holding the liquid line. Mark reads as SD and as a drink being poured |
| 2. Alpona seal | A circular alpona ring (original petal and dot geometry) enclosing an SD ligature whose D-spine is the stem of a coupe glass |
| 3. Rim mark | A geometric SD where the D's counter is a glass cross-section with a meniscus line and a citrus-wheel dot; works at 16 px |

Each option ships: full lockup (mark + English wordmark + Bengali wordmark "এসডি মকটেল অ্যান্ড ইভেন্ট ম্যানেজমেন্ট"), mark only, one-colour version (forest and ivory), favicon set (SVG + 32/16 ICO + 180 apple-touch), 512/192 app icons with maskable safe zone, and a 1200×630 social share image. Wordmarks are set in Tiro Bangla and converted to outlines for the SVG files.

### 4.2 Alpona ornament set (`src/components/brand/alpona/`)

Original SVG components with `currentColor` strokes, 1.25–1.5 px at 1×, `aria-hidden`:
- `MeniscusEdge`: curved section transition with a fine gold ornament line (forest ↔ ivory)
- `AlponaDivider`: horizontal petal-and-dot band for in-surface separation
- `AlponaCorner`: corner motif for featured image frames and print documents
- `AlponaFrame`: full frame for confirmation moments, menu cards and invitations
- `AlponaRosette`: round motif for empty states and loading
- `PourLine`: the continuous gold line (SVG path with draw-on animation) used in the booking process and hero exit

### 4.3 Illustration and icons

- Interface icons: Lucide at 1.5 px stroke (matches the alpona line weight). Never emoji as icons.
- Category illustrations (12 service categories, 17 dish categories, 6 event types, 6 themes): original single-weight line drawings in `forest`/`gold-ink` on ivory, `gold` on forest. Used wherever a real photo does not exist yet; labelled "Illustration" where they could be mistaken for work (themes say "Inspiration").
- **No stock photography, ever** (§0.4, §6). Real photos arrive through `pnpm assets:import`.

---

## 5. Motion

### 5.1 Tokens

| Token | Value | GSAP equivalent | Use |
|---|---|---|---|
| `dur-fast` | 120ms | 0.12 | Hover, press, toggles |
| `dur-base` | 180ms | 0.18 | Buttons, chips, small reveals |
| `dur-panel` | 240ms | 0.24 | Dialogs, drawers, sheets, expand/collapse (200–300 ms band) |
| `dur-page` | 360ms | 0.36 | Page transition fade + 12 px rise (never delays navigation > 250 ms) |
| `ease-out` | `cubic-bezier(.22,1,.36,1)` | `"expo.out"`-like custom | Entrances |
| `ease-pour` | `cubic-bezier(.65,0,.35,1)` | custom `"pour"` | Pour line, meniscus, thali landing |
| `stagger` | 60ms | 0.06 | First-view card entrance only |

### 5.2 Rules

- Hover and press animate `transform` and `opacity` only.
- Dialogs, drawers and expanders are interruptible (reverse from the current state).
- Number counters animate from the old value to the new one for prices and dashboard totals (300–500 ms), and announce the final value once through an `aria-live="polite"` region.
- Skeletons match the final layout exactly.
- `prefers-reduced-motion: reduce` → no scroll effects, no 3D motion, no Lenis, instant transitions; counters jump to the value.
- Use `useGSAP` with scoped cleanup; `ScrollTrigger.refresh()` after `document.fonts.ready` and image loads.
- All content is readable and every button works with JavaScript animation disabled.
- Movement tied to scrolling outside the 3D scenes is plain CSS (`rise` for cards, `matra` for the line over a title, D-328): the browser runs it without a script. It moves place only, never opacity, so text keeps its contrast.
- Soft wheel scrolling (Lenis) for a mouse only. A finger scrolls the page itself. Code that moves the page calls `glide()` in `motion/scroll.ts`, which gives way to the visitor.

### 5.3 The 3D scenes of the home page (D-319 to D-322; §5.5, §5.6, §5.7)

- Four scenes in `src/components/three/stage`: the stage (hero and "What we do"), the thali, the street of arches, the booking steps. Shapes are made in code; no model files; the light for reflections is made in code too.
- Colours: forest, gold and ivory, with alta red and marigold only on the objects.
- Every object can be used: drag turns the stage, a tap on an object goes to its service, a dish chip drops the dish on the thali.
- Inner pages: `PageStage` or `ServiceParade` in `PageTop` (D-323, `docs/PAGES-REDESIGN.md`). One scene for each page, never two.
- The drawn pictures in `public/stage` come from the same objects: `node scripts/stage-stills.mjs` after changing one.
- Loads right after the page itself (D-320), and only if WebGL2 is available, `navigator.connection.saveData` is false and reduced motion is off. Otherwise drawn pictures (AVIF/WebP) in a layout of their own.
- The camera measures the room the words leave free and puts the scene in it (`landing/layout.ts`, D-326). `side` there and in `globals.css` must stay the same rule.
- Between two services the stage turns along with the scrolling and rests at each one (D-327).
- Pauses when off-screen (IntersectionObserver) or the tab is hidden; pixel ratio capped at 1.75 and lowered on slow devices.
- Budget: 3D bundle + assets under 450 KB compressed; never part of panel bundles (checked by `scripts/check-bundles.mjs`).
- The LCP element is the headline text, never the canvas.

---

## 6. Components (Phase 1C builds the base set; later phases add domain components)

### 6.1 Base (restyled shadcn/ui; `src/components/ui`)

| Component | Notes |
|---|---|
| `Button` | Variants: primary, secondary (outline), quiet (text), danger; sizes sm/md/lg; loading state keeps width; ≥44 px tall on touch |
| `IconButton` | Requires `aria-label` |
| `Input`, `Textarea`, `Select`, `Combobox`, `Checkbox`, `RadioGroup`, `Switch` | Label always visible; help and error text slots; Bengali-friendly heights |
| `PhoneInput` | Indian mobile validation (+91, 10 digits starting 6–9) |
| `MoneyInput` | Rupees in, paise stored; tabular figures |
| `DatePicker`, `TimePicker`, `DateRangePicker` | Asia/Kolkata; Bengali month names with Western digits; min date / blocked dates |
| `Dialog`, `ConfirmDialog`, `ReasonDialog` | Reason dialog for voids, rejections, overrides, hiding low ratings |
| `Drawer`, `Sheet`, `MoreSheet` | Bottom sheet on mobile |
| `Tabs`, `SegmentedControl` | |
| `Toast` | Polite live region; never claims success before the server confirms |
| `Stepper` | Wizard steps; revisitable; progress animation |
| `ResponsiveTable` | Table on desktop, card list under 768 px (§5.8) |
| `Pagination`, `FilterBar`, `SearchInput` | |
| `Badge`, `StatusPill` | Label + icon + colour |
| `Timeline` | Booking status timeline (customer-simplified variant) |
| `Skeleton`, `EmptyState` (alpona rosette + one action), `ErrorState` (what happened, what to do) | |
| `HelpTip` | Definitions (finance terms, price fields) |
| `FileUpload` | Signed direct upload, progress, type and size errors |
| `Avatar`, `Tooltip`, `Breadcrumbs`, `PageHeader` | |

### 6.2 Brand and motion (`src/components/brand`, `src/components/motion`)

`Logo` (option, variant), `Wordmark`, alpona set (§4.2), `CategoryIllustration`, `ArchFrame`, `Reveal` (first-view entrance), `StaggerGroup`, `NumberCounter`, `PageTransition`, `PourLineDraw`, `useReducedMotion`, `useInViewOnce`, `splitWords` (Intl.Segmenter; never characters).

### 6.3 Domain components (built in their phases)

| Component | Phase |
|---|---|
| `PriceDisplay` (paise → `₹1,14,000`; "Price on Request"; "₹1,14,000 + items on request"; animated) | 1C |
| `PriceSummaryBar` (sticky mobile bar → full breakdown sheet), `PriceBreakdown` with "Estimate. Final price is confirmed in your quotation." | 1C shell, 5 |
| `LanguageSwitch`, `BengaliPrompt` (first visit) | 1C, 3 |
| `SiteHeader`, `SiteFooter`, `WhatsAppButton`, `QuickQuoteDialog`, `MapCard` | 3 |
| `PanelShell` (sidebar + bottom nav + More sheet), `NotificationBell` (polling) | 2 |
| `CategoryIndex`, `ThaliBuilder`, `CelebrationJourney`, `GalleryMosaic` + `Lightbox`, `ProcessLine` | 3 |
| `RateGrid`, `SlabEditor`, `ComponentMatrix`, `TestCalculator` | 4 |
| `MenuBuilder` (dish browser, slot list, drag/tap reorder, undo), `PackageCustomiser` | 5 |
| `EventWizard`, `BudgetMeter`, `OptimizerSuggestions` | 6 |
| `QuotationEditor`, `RevisionDiff`, `VendorQuoteCompare`, `AssignmentCard` | 7 |
| `UpiPayPanel` (QR + "Open UPI app" + "I have paid"), `ReceiptView`, finance `MetricTile` with definition tip | 8 |
| `DesignStudio`, `ManualThemePlanner`, `MenuCardEditor`, `InvitationEditor`, `GuestList`, `RsvpForm`, `TaskTimeline`, `CompareTray`, `LiveTracker` | 9 |

---

## 7. Text sketches

### 7.1 Landing page (390 px and 1440 px)

First sketch, from Phase 1A. The hero, "What we do", the plate, the celebrations and the booking steps now look as in §5.3.

```text
DESKTOP 1440                                                      MOBILE 390
┌──────────────────────────────────────────────────────────────┐   ┌────────────────────────┐
│ [mark] SD Mocktail & Event   Services Catering Packages       │   │[mark]  বাংলা  ☰ [Quote]│
│        Management            Build Your Event Gallery More ▾  │   ├────────────────────────┤
│                              বাংলা   Sign in ▾   (Get a Quote) │   │ FOREST                 │
├──────────────────────────────────────────────────────────────┤   │ Headline (Tiro, 3rem)  │
│ FOREST  "inside the glass"                                   │   │ support line           │
│  ┌─ 5 cols ─────────────────┐  ┌─ 7 cols ──────────────────┐ │   │ (Get a Quote)          │
│  │ Headline, Tiro, hero size │  │   3D glass, gold rim,     │ │   │ (Build Your Event)     │
│  │ (owner-editable text)     │  │   citrus wheel; still     │ │   │ [still image of glass, │
│  │ One support line          │  │   image until 3D loads    │ │   │  arched frame]         │
│  │ (Get a Quote) gold pill   │  │                           │ │   │~~~ meniscus ~~~~~~~~~~~│
│  │ (Build Your Event) outline│  │                           │ │   │ IVORY                  │
│  └───────────────────────────┘  └───────────────────────────┘ │   │ What we do             │
│ ~~~~~~ meniscus edge with gold alpona line ~~~~~~~~~~~~~~~~~~ │   │ ◄ swipe list of 12 ►   │
│ scroll: camera sinks through the drink, page surfaces on ivory│   │ [img][name][summary]   │
├──────────────────────────────────────────────────────────────┤   │ ...                    │
│ IVORY  What we do ──────────── (matra rule)                  │   └────────────────────────┘
│  Catering                         ┌──────────────────────┐   │
│  Decoration          ◄ hover/focus│ image or illustration│   │   Mobile notes: sticky header
│  Lighting                reveals  │ + summary + link     │   │   shrinks; WhatsApp button
│  Photography & Videography        └──────────────────────┘   │   bottom-right above any bar;
│  ... all 12 in Tiro, a typographic index                     │   celebrations become a
├──────────────────────────────────────────────────────────────┤   vertical list; thali stacks
│ Popular services: one large + two stacked (hidden if none)   │   above the dish chips; price
├──────────────────────────────────────────────────────────────┤   sits in a sticky mini bar
│ Build your plate                                             │   inside the section.
│  ┌──────────── thali (top view, ┐  Dish chips by category    │
│  │ brass ring, alpona rim)      │  [Fuchka] [Basanti Pulao] ...│
│  │ dishes land on tap           │  Items 10   Slab 7–10       │
│  └──────────────────────────────┘  ₹— per plate or            │
│                                    "Price on Request" (POR)   │
│                                    (Continue in Menu Builder) │
├──────────────────────────────────────────────────────────────┤
│ Featured packages: menu-card list rows (hidden if none)      │
├──────────────────────────────────────────────────────────────┤
│ FOREST  Celebrations: pinned horizontal journey ►►►          │
│  [arched photo] Wedding / বিয়ে  → [Reception] → [Birthday]...│
│  (illustrations labelled until real photos are published)    │
├──────────────────────────────────────────────────────────────┤
│ IVORY  Recent events: mosaic → expand to lightbox (if any)   │
│ Why choose us: owner statements, two columns, no numbers     │
│ Booking process: PourLine draws through                      │
│   1 Plan ── 2 Customise ── 3 Quotation ── 4 Advance ── 5 Celebrate │
│ Reviews: approved only; average shown only with ≥ 3          │
├──────────────────────────────────────────────────────────────┤
│ FOREST  Final call: (Get a Quote)  phone  WhatsApp           │
│ Footer: address, map card, service areas, social, policies   │
└──────────────────────────────────────────────────────────────┘
```

Sections without real data are hidden or show an honest alternative (§5.5). Headline copy is owner-editable `siteContent`; no invented claims or numbers.

### 7.2 Customer dashboard

```text
NEW CUSTOMER (no plans, no bookings)          RETURNING CUSTOMER
┌─────────────────────────────────────┐       ┌──────────────────────────────────────────┐
│ Forest band: "Namaskar, <name>"     │       │ Forest band: greeting                    │
├─────────────────────────────────────┤       ├──────────────────────────────────────────┤
│ How would you like to start?        │       │ Next event ─────────────────────────────  │
│ ┌ Build your event ───────────────┐ │       │ Wedding       14 Feb 2027  SD-ENQ-2027-0004│
│ │ Ten steps, prices as you go     │ │       │ Timeline: ●Submitted ●Review ○Quote ...   │
│ └─────────────────────────────────┘ │       │ (View booking)  (WhatsApp us)            │
│ ┌ Customise a package ────────────┐ │       ├───────────────────┬──────────────────────┤
│ └─────────────────────────────────┘ │       │ Needs your action │ Payments             │
│ ┌ Plan a menu ────────────────────┐ │       │ • Quotation R2 to │ Agreed  ₹1,93,000    │
│ └─────────────────────────────────┘ │       │   review (expires │ Paid    ₹50,000      │
│ Prefer to talk? WhatsApp / call     │       │   in 4 days)      │ Due     ₹1,43,000    │
│ [alpona rosette, quiet]             │       │ • Advance due     │ (verified only)      │
└─────────────────────────────────────┘       ├───────────────────┴──────────────────────┤
                                              │ Bookings 2   Pending quotations 1        │
                                              │ Confirmed 1  (each opens its list)       │
                                              │ Saved menus (3)   Saved packages (1)     │
                                              │ Recent notifications                     │
                                              └──────────────────────────────────────────┘
Mobile: one column; bottom nav [Home][Plan][Bookings][Alerts][More].
```

### 7.3 Menu builder (`/build/menu`)

```text
DESKTOP
┌ top bar: ← Back   "Wedding menu" (rename)   Saved ✓ / Saving… / Not saved yet   Share  ┐
├──────────────────────┬──────────────────────────────────────┬──────────────────────────┤
│ Find dishes          │ Your menu  (drag to reorder or ↑↓)   │ Price estimate (sticky)  │
│ [search: কষা / kosha]│ Starters                             │ Catering type [Complete▾]│
│ Category ▾ Veg|Non-veg│  ┌ slot: Fuchka              ⋮ ✕ ┐  │ Guests [ 800 ]           │
│ Premium ☐ Live ctr ☐ │  └──────────────────────────────┘  │ Items 18   Premium 2     │
│ ┌ dish row ────────┐ │  ┌ slot: Mutton / Chicken Kosha /│  │ Slab 15–18               │
│ │ illustr  নাম      │ │  │ Paneer (alternatives) counts 1│  │ Per plate  ₹810          │
│ │ Name  veg  premium│ │  └──────────────────────────────┘  │ Food      ₹6,48,000      │
│ │ (+ Add)           │ │ Main course ...                      │ Counters  ₹6,000         │
│ └──────────────────┘ │ "Removed Papad" (Undo)                │ Discount −₹20,000        │
│                      │ Hint: "1 more item keeps the same    │ Estimate  ₹6,34,000      │
│                      │ rate" (MB-09)                        │ Estimate. Final price is │
│                      │                                      │ confirmed in your        │
│                      │                                      │ quotation.               │
│                      │                                      │ (Save) (Request quote)   │
└──────────────────────┴──────────────────────────────────────┴──────────────────────────┘
MOBILE: tabs [Dishes | My menu (18)]; tap to add, long-press or handle to drag, ↑↓ buttons
as the non-drag alternative; sticky bottom bar "₹6,34,000 estimate ⌃" expands to the full
breakdown sheet; price changes announced politely (aria-live).
```

### 7.4 Owner panel layout

```text
DESKTOP ≥1024
┌ forest sidebar 264px ─┬ top bar: [Search name, phone, SD-BK…]  Needs attention (7)  Owner ▾ ┐
│ [mark] Owner          ├────────────────────────────────────────────────────────────────┤
│ Overview              │ Page header: Bookings              (New quotation) (Export CSV) │
│   Dashboard           │ Filters: status ▾  event date ▾  search                         │
│ Sales           ▾     │ ┌ table (dense, 44px rows) ──────────────────────────────────┐ │
│   Enquiries   (3)     │ │ Number  Customer  Event date  Status  Agreed  Due  Margin  │ │
│   Quotations          │ │ ...                                                        │ │
│   Bookings            │ └────────────────────────────────────────────────────────────┘ │
│   Vendor Assignments  │ pagination                                                      │
│   Customers           │                                                                 │
│ Catalogue ▸ Pricing ▸ │                                                                 │
│ Vendors ▸ Money ▸     │                                                                 │
│ Marketing ▸ System ▸  │                                                                 │
└───────────────────────┴─────────────────────────────────────────────────────────────────┘
MOBILE <1024: top bar with search icon; content as cards (ResponsiveTable);
bottom nav [Dashboard][Enquiries][Bookings][Payments][More]; More opens a sheet listing all
eight groups and 30 items. Every dashboard number opens its list and shows its definition.
```

Vendor panel mirrors this layout with five items and no sidebar groups; the customer panel uses the forest header band instead of a sidebar on desktop (calmer), with the same bottom navigation pattern on mobile.

---

## 8. Voice and copy

- Plain verbs, sentence case, active voice. A button says what happens: "Send quotation", then the toast says "Quotation sent".
- Honest states only: "Awaiting verification", "Opened in WhatsApp", "Link shared", "Price on Request", "AI-assisted idea", "Estimate". Never "Delivered", "Paid" before verification, or "Saved" before the server confirms.
- Errors say what happened and what to do next, never apologise vaguely, and keep what the user typed.
- Empty states invite one action.
- Bengali: polite আপনি form; everyday words people use ("বুকিং", "মেনু", "কোটেশন"); natural phrasing reviewed in Phase 10.

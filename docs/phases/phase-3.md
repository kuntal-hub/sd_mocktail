# Phase 3: Public website

**Next step:** none on this branch: merge `wave1/phase-3` into main (notes: `docs/wave/p3.md`).

Ticked = finished and checked in the browser and by tests. Measurements and gaps: `docs/wave/p3.md`.

Status: see `docs/PROGRESS.md`.
Prerequisites: Phase 2 DONE.
Read (requirements.md): §0.4, §5, §6, §7, §8.1 (SRV-01, 02), §14.8, §18.1, §18.2 (REV-03, 04), §19.5. Use the design and animation skills.
Also read: `docs/DESIGN-SYSTEM.md` (all), `docs/ARCHITECTURE.md` §4.1, §6.3, §6.10, §7; `docs/DATA-MODEL.md` §2 (siteContent, eventTypes, themes), §4 (serviceCategories, services), §6 (enquiries, bookings: only fields used by D-073), §9 (galleryItems, reviews), §10 (contactMessages).
Decisions to apply: D-022, D-047, D-048, D-060…D-064, D-073.

## Goal
The complete public site in both languages with the 3D hero and all landing sections, real data only, and owner management for content, categories, basic services, gallery and themes.

## Tasks (outline; refine at the start of the session)

- [x] 3.0 Labelled sample artwork until the client's photos arrive (D-091): original branded pictures with a visible "Sample picture" label, `isDemo: true`, never shown in production, replaced by `pnpm assets:import`. No videos, no audio. Files: `scripts/sample-pictures.ts`, `scripts/seed.ts` (`--demo`)
- [x] 3.1 Site layout: `SiteHeader` (nav per PUB-18, only built items; language switch; sign-in menu; Get a Quote), `SiteFooter`, floating `WhatsAppButton`, `BengaliPrompt`, page transitions, Lenis (public only, off for reduced motion). Files: `src/app/[locale]/(site)/layout.tsx`, `src/components/site/*`
- [x] 3.1b Illustrations, second set (deferred from 1C.6): 12 service categories and 6 themes in the event-type style (`src/components/brand/illustrations/`, README there); themes are labelled "Inspiration". Files: `src/components/brand/illustrations/{services,themes}.ts`.
- [x] 3.2 (categories and event types: built in Phase 4) Seed real starting data: 12 categories, 6 event types, 6 themes, policy drafts marked "Draft: owner must review". Files: `scripts/seed.ts`, `src/modules/{catalog,themes,business}/seed.ts`
- [x] 3.3 Owner content management: site content blocks, team, FAQ, why-choose-us, policies (with to-do in setup guide), contact hours. Files: `src/app/admin/business-profile/*`, `src/modules/content/*`
- [x] 3.4 (built in Phase 4) Categories and basic services admin (add, edit, reorder, activate, archive; subcategories). Files: `src/app/admin/{service-categories,services}/*`, `src/modules/catalog/*`
- [x] 3.5 (a HEIC file that really decodes was not available to test with) Asset import script (§6, D-064): rotation, metadata strip (assert no GPS), AVIF/WebP + blur, storage upload, unpublished gallery items, content-hash skip, report, HEIC handling, `info.json`. Files: `scripts/import-assets.ts`, `tests/integration/import-assets.test.ts`
- [x] 3.6 Admin gallery: bulk upload, bulk tagging, ordering, publish/unpublish with consent + real-event confirmation, videos (size limit) or YouTube links. Files: `src/app/admin/gallery/*`, `src/modules/gallery/*`
- [x] 3.7 Landing page sections LP-01…LP-13 (DESIGN-SYSTEM §7.1); sections without data hidden; thali shows counts now (prices in Phase 5). Files: `src/app/[locale]/(site)/page.tsx`, `src/components/site/landing/*`
- [x] 3.8 3D hero (DESIGN-SYSTEM §5.3): procedural glass, capability gate, still fallback, pause off-screen, DPR cap, lazy chunk. Files: `src/components/three/*`
- [x] 3.9 Public pages: About (+team), Services (filter, search), category and service detail (pricing shows POR until Phase 4), Catering (types described from content; sample menu in Phase 5), Gallery (filters + lightbox), Themes, Reviews (external testimonials; average only with ≥3), Contact (form + map card), Team, Service Areas, FAQ (hidden when empty), policies. Files: `src/app/[locale]/(site)/**`
- [x] 3.10 Contact form and quick quote (honeypot, timing, rate limit); quick quote creates enquiry + booking case (D-073) + owner notification; owner Enquiries list (read-only for now). Files: `src/modules/{content,enquiries,bookings}/*`, `src/app/admin/enquiries/*`
- [x] 3.11 External testimonials management (REV-03). Files: `src/app/admin/reviews/*`, `src/modules/reviews/*`
- [x] 3.12 SEO: per-page metadata in both languages, hreflang, sitemap, robots (admin excluded), LocalBusiness + FAQ JSON-LD, share images. Files: `src/app/sitemap.ts`, `src/app/robots.ts`, `generateMetadata` in pages
- [x] 3.13 Bundle checks and Lighthouse runs; results in `docs/wave/p3.md`, for PROGRESS.md "Measurements". Files: `scripts/check-bundles.mjs`
- [x] 3.14 (looked at 360, 768 and 1440 px, the sizes of the browser tests) Screenshots at 390 and 1440 px, critical review against §5, improve the weakest three things.

## Acceptance (§23)

- [x] Targets in §5.7 met and measured results recorded. (Landing page performance 92 in English, 86 in Bengali; largest paint 1.1 to 2.2 s on the slowed connection, the method the user chose on 26 December 2026, D-245. In Lighthouse's default method the largest paint stays at 3.2 to 4.7 s. See `docs/wave/p3.md`.)
- [x] Reduced-motion, no-WebGL and data-saver versions checked with screenshots.
- [x] Imported photos have no GPS data.
- [x] No invented content appears.
- [x] Both languages complete.
- [x] Phase gate (§0.3): every check passes (2026-12-26, on `wave3/speed`, which holds main up to b377782; see `docs/wave/p3.md`).

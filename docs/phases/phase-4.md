# Phase 4: Catalogue and pricing engine

Status: built in branch wave1/phase-4 (parallel wave 1), waiting for the merge. Notes: `docs/wave/p4.md`.
**Next step:** the coordinator merges this branch, runs the full browser suite, and reminds the user of assumptions A-1 to A-7 (4.13).
Prerequisites: Phase 3 DONE.
Read (requirements.md): §2, §4.3, §8.1–8.3, §9, §19.1, §22.
Also read: `docs/ARCHITECTURE.md` §6.1, §7; `docs/DATA-MODEL.md` §4 (all catalogue collections), §2 (settings.tax), `businesses.pricingRevision`.
Decisions to apply: D-014, D-017, D-030…D-036, D-043, D-070.

## Goal
The central pricing engine, built test-first, and every owner screen that feeds it.

## Tasks (outline; refine at the start of the session)

- [x] 4.0 Catalogue contract for Phase 3 (tag `contract-catalog`): categories, services, event types, starting data
- [x] 4.1 Engine types and test configuration from §9.7 (test-only; never seeded). Files: `src/core/pricing/{types,test-config}.ts`
- [x] 4.2 Write failing tests for cases 1–13 and the property/edge tests (PTEST-01…08), then implement: slab validation, item counting (slots, `countsTowardSlab`, alternatives), rate lookup (exact → ANY → POR), catering types and components, service rules (all SRV-04 types, min/max, min charge, dates), zones/transport, discounts (best single automatic, cap, min order, ≥0), tax (D-034), rounding (D-036), status PRICED/PARTIAL/ON_REQUEST, hints (next slab, guest slab), package difference pricing with step attribution and offset (D-032, D-033), server-only cost function. Files: `src/core/pricing/*.ts`, `src/core/pricing/*.test.ts`
- [x] 4.3 Public config builder (selling prices only, cached, tag `pricing`, includes config version) and full server config loader. Files: `src/modules/pricing/queries.ts`, forbidden-field test on the public config
- [x] 4.4 Service management with all pricing rule types (selling, cost, additional charges, vendor rate; limits; dates); seed add-on services (SRV-03); archive behaviour (SRV-07). Files: `src/app/admin/services/[id]/*`, `src/modules/catalog/*`
- [x] 4.5 Food catalogue: 17 categories seed; dish form with FOOD-04 help text; quick add, bulk edit, CSV import/export (formula-safe); search keywords. Files: `src/app/admin/catering/dishes/*`, `src/modules/food/*`
- [x] 4.5b Illustrations, third set (deferred from 1C.6): 17 dish-category icons in the same line style, used where a dish has no photo. Files: `src/components/brand/illustrations/dishes.ts`.
- [x] 4.6 Menu templates (create, edit, duplicate, archive, feature) + seed "Bengali Wedding Catering, 800 guests" (19 slots, Bengali names, no prices). Files: `src/app/admin/menus/*`, `src/modules/menus/*`
- [x] 4.7 Catering Management: types, servingMode, component matrix. Files: `src/app/admin/catering/*`, `src/modules/catering/*`
- [x] 4.8 Catering Pricing Manager: slab editor (rejects gaps/overlaps/inverted), spreadsheet-like rate grid per type (copy, % adjust), test calculator beside it; saving creates a dated version; old versions readable. Files: `src/app/admin/catering/pricing/*`, `src/components/admin/pricing/*`
- [x] 4.9 Pricing Management: zones (transport rules; public flag), discounts, tax setting, version history, `pricingRevision` bumps + audit. Files: `src/app/admin/pricing/*`, `src/modules/pricing/*`
- [x] 4.10 Service detail and catering pages now show real "from" prices or POR. Files: public service pages (the prices are ready in the catalogue data; the pages are p3's)
- [x] 4.11 Bengali translation gaps report (ADM-07.T). Files: `src/app/admin/settings/translations/*`
- [x] 4.12 Setup guide items: rates, dishes.
- [x] 4.13 (asked on 2026-12-25, no answer yet) At the end: remind the user of assumptions A-1…A-7 (§22).

## Acceptance (§23)

- [x] All cases in §9.7 pass exactly.
- [x] The browser configuration contains no cost fields.
- [x] Empty rates show "Price on Request".
- [x] Saving a new rate creates a version and leaves the old one readable.
- [x] Phase gate (§0.3): passed on the branch, and with the full browser suite after the merge of Phase 3 (2026-12-26).

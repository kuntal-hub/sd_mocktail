# Phase 5: Menu builder and packages

Status: see `docs/PROGRESS.md`.
Prerequisites: Phase 4 DONE.
Read (requirements.md): §8.3, §8.4, §9, §10, §18.3, §20 (Catering, Packages). Use the design and animation skills.
Also read: `docs/DESIGN-SYSTEM.md` §7.3, §6.3; `docs/ARCHITECTURE.md` §4.2, §6.1–6.2; `docs/DATA-MODEL.md` §4 (packages), §5 (savedMenus, events), §11 (shareLinks).
Decisions to apply: D-023, D-040, D-048, D-049.

## Goal
Customers build and save menus and customise packages with live, server-confirmed prices; the owner builds packages.

## Tasks (outline; refine at the start of the session)

- [x] 5.1 Redux store + slices (`menuBuilder`, `packageCustomiser`) with localStorage mirror and server sync (`clientRev`). Files: `src/store/*`
- [x] 5.2 Menu builder `/build/menu`: dish browser with Bengali/English/Latin search (D-070), filters, add/remove/replace with alternatives, reorder by drag **and** buttons, undo, start from empty/template/saved, live price panel (`PriceBreakdown`, `PriceSummaryBar`), next-slab hint, preview. Files: `src/app/[locale]/(builder)/build/menu/*`, `src/modules/menus/components/*`
- [x] 5.3 Saved menus: save, rename, duplicate, reopen, delete; offline-tolerant; `/account/menus`. Files: `src/modules/menus/*`, `src/app/[locale]/account/menus/*`
- [x] 5.4 Share links (private, view-only, revocable, expiring) + WhatsApp share + `/[locale]/r/[token]` menu view + opened beacon (D-048). Files: `src/modules/shares/*`, `src/app/[locale]/r/[token]/*`, `src/app/api/share/[token]/opened/route.ts`
- [x] 5.5 Independent catering booking draft `/build/catering` (type, guests, menu, components) saved as an event draft (submission in Phase 6). Files: `src/app/[locale]/(builder)/build/catering/*`
- [x] 5.6 Admin package builder: all PKG-03 fields, customisation rules, base set, special per-plate rate → offset, below-cost warning; Catering Base Package seed (unpriced, unpublished). Files: `src/app/admin/packages/*`, `src/modules/packages/*`
- [ ] 5.7 Public package pages with filters and detail; "Customise". Files: `src/app/[locale]/(site)/packages/*`
- [x] 5.8 Package customiser `/build/package/[slug]`: own copy, live difference lines (PKP-07), required vs optional services, "This package was updated" keep/refresh. Files: `src/app/[locale]/(builder)/build/package/*`
- [ ] 5.9 Connect landing "Build your plate" to the engine and carry the selection into the menu builder; Catering page sample menu and links; featured packages section. Files: landing components
- [ ] 5.10 E2E lists TP-01 (catering) and TP-02 (packages); cases 12 and 13 through the UI.

## Acceptance (§23)

- [x] Cases 12 and 13 work through the interface.
- [x] Template unchanged after customising.
- [x] Save and reopen gives the same price.
- [x] Dragging and tapping both work on a phone.
- [ ] The full catering and package lists in §20 pass.
- [ ] Phase gate (§0.3).

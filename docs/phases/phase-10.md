# Phase 10: Hardening, full testing and launch

Status: see `docs/PROGRESS.md`.
Prerequisites: Phase 9 DONE.
Read (requirements.md): §0.3, §0.4, §5.6–5.8, §18, §19, §20, §22, and `docs/COVERAGE.md`.
Also read: `docs/ARCHITECTURE.md` §10–12; `docs/DATA-MODEL.md` §13 (size).

## Goal
Prove every row in COVERAGE.md in the running app, fix what is missing, and make the project ready for a production deployment that someone else can follow.

## Tasks (from §23, in order)

- [ ] 10.1 Go through **every row** in `docs/COVERAGE.md` and prove it works in the running app; build anything missing; set every row to DONE or GAP with a reason.
- [ ] 10.2 Click every button and link in every area (automated crawler where possible); fix dead ones. Files: `e2e/crawl/*`
- [ ] 10.3 Run all five journeys and all lists in §20.
- [ ] 10.4 Security review against §19.2; accessibility review (axe + keyboard); dependency audit (`pnpm audit`), confirm TypeScript 6.0.x and a single mongodb 7.x.
- [ ] 10.5 Review every screen in Bengali for language quality and overflow at 320 px.
- [ ] 10.6 Performance pass on public and customer pages, and on database queries with realistic data volume (seeded demo data in a test database; check indexes with `explain()`); storage quota warning at 80%.
- [ ] 10.7 Backup, export and tested restore into an empty database; SETUP section on Atlas snapshots.
- [ ] 10.8 Production check: no demo data, no console email, no local storage; add `pnpm check:production`. Files: `scripts/check-production.ts`
- [ ] 10.9 Finish `docs/SETUP.md`; write `docs/OWNER-GUIDE.md` (simple guide to daily tasks).
- [ ] 10.10 Deploy guide for Vercel (Pro needed for commercial use) and for Docker; build and run the Docker image.
- [ ] 10.11 Confirm out-of-scope items are absent and provider interfaces are clean (OOS-01, OOS-02).

## Acceptance (§23)

- [ ] The coverage table has no gaps, or each remaining gap is named to the user with its reason.
- [ ] All gates pass.
- [ ] A fresh production-like setup works by following the written steps only.

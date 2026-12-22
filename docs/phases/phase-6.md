# Phase 6: Event builder and customer panel

Status: see `docs/PROGRESS.md`.
Prerequisites: Phase 5 DONE.
Read (requirements.md): §11, §12, §14.2, §15.2 (first two rows), §17.1, §19.4, §20 (Build My Own Event). Use the design skill.
Also read: `docs/DESIGN-SYSTEM.md` §7.2; `docs/ARCHITECTURE.md` §4.2, §4.4, §6.2–6.3, §8; `docs/DATA-MODEL.md` §5 (events), §6 (enquiries, bookings, statusHistory), §2 (calendarBlocks, settings).
Decisions to apply: D-011, D-015, D-024, D-041, D-049, D-050, D-074; Q-1 answer for booking numbers.

## Goal
The ten-step wizard with autosave, guest drafts that survive sign-up, budget tools, single-service booking, real enquiry submission, and the customer dashboard.

## Tasks (outline; refine at the start of the session)

- [ ] 6.1 `eventWizard` slice; wizard `/build/event` with 10 steps, revisitable after step 1, skipped steps for unselected services, running total from step 3, catering step reusing the menu builder. Files: `src/store/eventWizard.ts`, `src/app/[locale]/(builder)/build/event/*`, `src/modules/events/*`
- [ ] 6.2 Autosave (browser at once; server when signed in; "Saved" after ack); guest draft claim after sign-up/sign-in; expired-session re-auth dialog. Files: `src/modules/events/actions.ts`, `src/components/builder/*`
- [ ] 6.3 Dates: future only, minimum notice, overnight events; availability check (blocked dates, simple per-day count) with "Please check with us for this date". Files: `src/core/dates.ts`, `src/modules/bookings/availability.ts`, `src/app/admin/settings/*` (blocked dates, minimum notice)
- [ ] 6.4 Budget: step 2 modes, over-budget display, strict warning; Budget Planner `/account/budget`. Files: wizard step, `src/app/[locale]/account/budget/*`
- [ ] 6.5 Budget Optimizer (rule-based, engine-priced savings, one-tap apply with undo, never POR as fitting, no AI wording). Files: `src/modules/events/optimizer.ts` + tests
- [ ] 6.6 Single-service booking `/build/service/[service]`; catering-only and package drafts submit through the same path. Files: `src/app/[locale]/(builder)/build/service/*`
- [ ] 6.7 Enquiry submission: idempotency key, transaction (counters, enquiry frozen copy, booking case, status history, notifications, email outbox), confirmation page; preferred vendor field. Files: `src/modules/{enquiries,bookings}/*`, `src/app/[locale]/(builder)/build/submitted/*`
- [ ] 6.8 Customer dashboard (start screen for new customers), All Services, Packages, Gallery panel views (D-041), My Bookings list and detail (basic), WhatsApp with booking number, Saved items (events, packages, menus). Files: `src/app/[locale]/account/**`
- [ ] 6.9 Admin enquiry inbox: list, detail, opening moves to Under Review (WF-T02). Files: `src/app/admin/enquiries/*`
- [ ] 6.10 "Use this theme" button on theme pages now routes into the wizard (THM-03).
- [ ] 6.11 E2E: TP-03 (50/100/300/500/800 guests), double tap → one enquiry, offline and expired-session tests, journey J-02 (Catering Base Package in Bengali at 360 px).

## Acceptance (§23)

- [ ] 50, 100, 300, 500 and 800 guest tests pass.
- [ ] A double tap creates one enquiry.
- [ ] Losing the connection or session loses no data.
- [ ] Every optimizer saving equals the engine's difference.
- [ ] Phase gate (§0.3).

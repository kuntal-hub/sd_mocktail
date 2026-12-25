# Phase 7: Quotations, bookings and vendor panel

Status: see `docs/PROGRESS.md`.
Prerequisites: Phase 6 DONE.
Read (requirements.md): §2 (IMP-07, 09, 12), §13, §15.2, §15.3, §17, §18.3, §19.2, §22.
Also read: `docs/ARCHITECTURE.md` §4.5–4.7, §6.4, §6.6, §6.9; `docs/DATA-MODEL.md` §6 (all), §7 (all), §10, §11 (reminderKeys, shareLinks).
Decisions to apply: D-016, D-019, D-020, D-038, D-044, D-071, D-074.

## Goal
The full booking state machine, quotations with revisions and printing, snapshots and change orders, vendor assignments and the complete vendor panel, notifications for every step, and the daily job. Expect this phase to take several sessions; resume from PROGRESS.md.

## Tasks (outline; refine at the start of the session)

- [x] 7.1 `core/workflow`: booking machine (all transitions in §15.2, owner correction with reason) and assignment machine (WF-07), test-first with every illegal move. Files: `src/core/workflow/*`
- [x] 7.2 Booking service: transitions with status history, simplified customer timeline. Files: `src/modules/bookings/*`
- [x] 7.3 Vendor quotation requests (one or more vendors), vendor accept/reject/quote/revise, owner side-by-side comparison with rating, availability, past work, selling price, live margin; agreed cost frozen. Files: `src/modules/assignments/*`, `src/app/admin/{bookings,assignments}/*` Ratings join the comparison with the reviews of Phase 9.
- [x] 7.4 Quotation builder: create from enquiry/package/blank, engine lines, owner overrides with notes, cost/margin per line (owner only), manual discount, all priced before sending, send, duplicate, revise, history; quotation expiry computed on read. Files: `src/modules/quotations/*`, `src/app/admin/quotations/*` "From a package" joins with Phase 5 (one place: `startingInput` in `src/modules/quotations/service.ts`).
- [x] 7.5 Print page `/print/quotation/[revisionId]` in the customer's language (premium look; Bengali conjunct check); share by secure link and WhatsApp. Files: `src/app/print/quotation/*`
- [x] 7.6 Customer quotation view: revisions with highlighted differences, request changes with comment, accept (snapshot), reject with reason (Negotiation or Cancelled), renewal request when expired. Files: `src/app/[locale]/account/bookings/[id]/quotation/*`
- [x] 7.7 Snapshots (immutable) and change orders (change requests → revision → acceptance → new snapshot). Files: `src/modules/bookings/snapshots.ts`, `src/modules/bookings/change-requests.ts` Both live in `src/modules/bookings/service.ts`.
- [x] 7.8 Minimal owner "record verified payment" form to confirm advances (no fake payment; Phase 8 expands); Awaiting Advance → Confirmed with advance check or override reason. Files: `src/modules/payments/*` (minimal), `src/app/admin/payments/*`
- [x] 7.9 Complete vendor panel: dashboard, assignments, details with limited customer info (phone only after confirmation + owner permission), calendar (auto-marked, clash warning), services and rate card (owner approval), areas, portfolio (owner approval), progress updates and completion photos, performance. Files: `src/app/[locale]/vendor/**`, `src/modules/vendors/*`
- [x] 7.10 Admin: vendor rate-card approvals, portfolio approvals; capacity settings (max events/day) and owner capacity warnings; quotation validity and default advance settings. Files: `src/app/admin/{vendors,settings}/*`
- [x] 7.11 Cancellation requests (customer) and owner approval with charge (D-038). Files: `src/app/[locale]/account/bookings/[id]/cancel/*` The form is on the booking page itself.
- [x] 7.12 Notifications for every step (NTF rows assigned to Phase 7) in the recipient's language; email for quotation ready/revised, booking confirmed, new assignment. Files: `src/modules/notifications/templates/*`
- [x] 7.13 Daily job `POST /api/cron/daily` (CRON_SECRET; expiry, event reminders, safe to run twice) + `vercel.json`; SETUP alternatives. Files: `src/app/api/cron/daily/route.ts`, `vercel.json`, `docs/SETUP.md`
- [x] 7.14 Owner global search (D-071). Files: `src/app/admin/search/*`
- [x] 7.15 Tests: journey J-01 up to vendor completion; J-05 (rate change does not alter accepted quotation); vendor forbidden-field and cross-vendor tests.
- [ ] 7.16 At the end: remind the user of assumptions A-1…A-7 (§22).

## Acceptance (§23)

- [ ] Journey 1 passes up to vendor completion.
- [x] Every illegal status move is refused.
- [x] Changing rates does not alter an accepted quotation.
- [x] Vendor responses pass the forbidden-field test.
- [x] Bengali quotation prints correctly.
- [ ] Phase gate (§0.3).

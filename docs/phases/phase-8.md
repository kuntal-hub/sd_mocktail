# Phase 8: Payments, expenses and accounts

Status: see `docs/PROGRESS.md`.
Next step: none, the phase is done. Phase 9 is next.
Prerequisites: Phase 7 DONE.
Read (requirements.md): §2 (IMP-05, 06, 08), §15.1 (dashboard), §15.4, §16, §20 (Finance), §22.
Also read: `docs/ARCHITECTURE.md` §6.5; `docs/DATA-MODEL.md` §8 (all), §6 (bookings money fields, bookingSnapshots).
Decisions to apply: D-018, D-034…D-039, D-072; Q-3, Q-4, Q-5 answers.

## Goal
Correct money: customer payments with UPI and verification, receipts, refunds, vendor payments, expenses, commissions, partnership, all reports from `core/finance`, and the real admin dashboard.

## Tasks (outline; refine at the start of the session)

- [x] 8.1 `core/finance` test-first: every definition in §16.2, period rules, cross-check, cash flow; the three examples in §16.2 and PTR-06 exactly. Files: `src/core/finance/*`
- [x] 8.2 Customer payments: kinds, fields, statuses (only verified counts), UPI panel (QR, open app, reference + screenshot, "confirmed after we verify it"), owner entry of cash/UPI, verify/reject, repeated reference warning, overpayment confirmation, idempotency. Files: `src/modules/payments/*`, `src/app/[locale]/account/bookings/[id]/payments/*`, `src/app/admin/payments/*`
- [x] 8.3 Receipts (verified only, running number, customer's language) at `/print/receipt/[paymentId]`. Files: `src/app/print/receipt/*`
- [x] 8.4 Refunds (three kinds) and cancellation settlement; Refund Pending → Refunded. Files: payments module, workflow
- [x] 8.5 Vendor payments (never expenses; over-agreed confirmation) + vendor panel payments page. Files: `src/modules/vendorPayments/*`, `src/app/[locale]/vendor/payments/*`
- [x] 8.6 Expenses (categories, bill photo, partner-paid). Files: `src/modules/expenses/*`, `src/app/admin/expenses/*`
- [x] 8.7 Commissions (payable/receivable, fixed or % with base; no default). Files: `src/modules/commissions/*`, `src/app/admin/commissions/*`
- [x] 8.8 Partnership: partners, share agreements (100%, dated), ledger, distributions (confirmation, over-undistributed warning), settlement, history. Files: `src/modules/partnership/*`, `src/app/admin/partners/*`
- [x] 8.9 Reports: date-wise, monthly, booking-wise, service-wise, cash flow, P&L, projection view; CSV (formula-safe) and print; all agree for the same period. Files: `src/modules/reports/*`, `src/app/admin/{reports,profit-loss}/*`, `src/app/print/report/*`
- [x] 8.10 Admin dashboard with real figures, charts, "Needs attention", drill-down and definitions. Files: `src/app/admin/page.tsx`
- [x] 8.11 Referrals (off by default; codes; rewards approved; discount or payout; counted once). Files: `src/modules/referrals/*`, `src/app/admin/referrals/*`, `src/app/[locale]/account/referrals/*`
- [x] 8.12 Due-payment reminders (daily job), WhatsApp payment reminders, owner payment alerts. Files: cron, notifications
- [x] 8.13 Backup & Export screen: CSV per module, JSON backup; `pnpm backup` / `pnpm restore` scripts. Files: `src/app/admin/backup/*`, `src/app/api/export/*`, `scripts/{backup,restore}.ts`
- [x] 8.14 Setup guide items: UPI ID. Customer dashboard payment summary and due. Customer refund status (CUS-09.R).
- [x] 8.15 Tests: TP-04 finance list; journeys J-03 and J-04; an unverified payment changes nothing.
- [x] 8.16 At the end: remind the user of assumptions A-1…A-7 (§22).

## Acceptance (§23)

- [x] Every example in §16.2 and §16.4 passes exactly. (`src/core/finance/*.test.ts`)
- [x] All reports agree with each other for the same period. (`tests/integration/accounts.test.ts`)
- [x] An unverified payment changes nothing. (`tests/integration/bookings.test.ts`, `e2e/flows/payments.spec.ts`)
- [x] Journeys 3 and 4 pass. (`e2e/flows/payments.spec.ts`)
- [x] Phase gate (§0.3), see the log in `docs/PROGRESS.md`.

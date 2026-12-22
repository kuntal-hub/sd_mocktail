# Phase 9: Customer attraction features

Status: see `docs/PROGRESS.md`.
Prerequisites: Phase 8 DONE.
Read (requirements.md): §3.3, §14, §17.3, §17.4, §18.2, §18.3, §19.2. Use the design and animation skills.
Also read: `docs/ARCHITECTURE.md` §4.4, §5 (family permissions), §6.8; `docs/DATA-MODEL.md` §5 (eventGuests, eventTasks, eventActivityLogs, familyCollaborators, eventComments, savedDesigns, tastingRequests), §7 (trackerUpdates), §9 (reviews), §3 (vendors.publicProfile).
Decisions to apply: D-037, D-048, D-021.

## Goal
All 12 attraction features working end to end. Expect several sessions; resume from PROGRESS.md.

## Tasks (outline; refine at the start of the session)

- [ ] 9.1 AI Event Design Studio: AI provider interface (none | gemini, model from env), no personal details, outside-AI notice before image upload, Zod-validated reply, unknown services discarded, prices from engine, real gallery images by tags, "AI-assisted idea", edit/save/send to wizard, per-customer and daily limits. Files: `src/lib/ai/*`, `src/modules/ai/*`, `src/app/[locale]/account/design-studio/*`
- [ ] 9.2 Manual Theme Planner (no key, error, limit): owner-managed options, same save/use steps, no AI wording. Files: `src/modules/ai/manual.ts`, components
- [ ] 9.3 Digital Menu Designer: ≥6 original templates, EN/BN/both, edit, preview, save, share, image export after fonts load, print/PDF. Files: `src/modules/designs/*`, `src/app/print/menu-card/*`
- [ ] 9.4 Invitation Maker: ≥8 original templates across event types, EN/BN, photo, RSVP link + QR, share, image and PDF export. Files: `src/modules/designs/*`, `src/app/print/invitation/*`
- [ ] 9.5 Guest management and RSVP: list, CSV import, paste, groups, private no-login links, statuses ("Link shared", "Opened" via beacon), check-in, confirmed count, catering quantity adjustment (draft update or change request). Files: `src/modules/events/guests/*`, `src/app/[locale]/r/[token]/*`
- [ ] 9.6 Planning timeline: generated tasks, owner default template, customer tasks, assign to family, auto-complete rules. Files: `src/modules/events/tasks/*`
- [ ] 9.7 Food tasting: request, owner approve/propose/decline, reminder, charge as payment, deduct setting (D-037). Files: `src/modules/tastings/*`
- [ ] 9.8 Compare services and vendors + Featured Vendors admin: approved and published only, public "from" prices or POR, availability on the chosen date, genuine reviews, preferred vendor into the enquiry. Files: `src/app/[locale]/(site)/compare/*`, `src/app/admin/vendors/featured/*`
- [ ] 9.9 Family collaboration: invites, permissions enforced on the server, suggestions, comments, shared budget, activity, removal; share menus with family (MB-07.F). Files: `src/modules/events/family/*`, `src/app/[locale]/invite/[token]/*`
- [ ] 9.10 Event-day live tracker: relevant steps only, owner/assigned vendor updates with photo, corrections logged, 15 s polling, "Updated N minutes ago". Files: `src/modules/assignments/tracker.ts`, `src/app/api/poll/tracker/*`
- [ ] 9.11 Reviews: submission after completion (once per booking), moderation (approve, hide with reason for low ratings, feature, reply; no editing), vendor feedback view; review request and tasting reminder in the daily job. Files: `src/modules/reviews/*`, `src/app/admin/reviews/*`
- [ ] 9.12 Confirm Budget Optimizer, gallery and themes are complete; saved designs and invitations in Saved items.
- [ ] 9.13 Tests: AI without key shows manual planner; AI replies with unknown services or prices rejected; Bengali conjuncts correct in exported images; view-only family member cannot edit via direct server call; journey J-01 through the review.

## Acceptance (§23)

- [ ] All 12 work end to end.
- [ ] Removing the AI key shows the manual planner with no AI wording.
- [ ] AI replies with unknown services or prices are rejected in tests.
- [ ] Bengali conjuncts are correct in exported images.
- [ ] A family member with view access cannot edit by calling the server directly.
- [ ] Phase gate (§0.3).

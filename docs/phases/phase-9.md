# Phase 9: Customer attraction features

Status: see `docs/PROGRESS.md`.
Prerequisites: Phase 8 DONE.
Read (requirements.md): §3.3, §14, §17.3, §17.4, §18.2, §18.3, §19.2. Use the design and animation skills.
Also read: `docs/ARCHITECTURE.md` §4.4, §5 (family permissions), §6.8; `docs/DATA-MODEL.md` §5 (eventGuests, eventTasks, eventActivityLogs, familyCollaborators, eventComments, savedDesigns, tastingRequests), §7 (trackerUpdates), §9 (reviews), §3 (vendors.publicProfile).
Decisions to apply: D-037, D-048, D-021.

## Goal
All 12 attraction features working end to end. Expect several sessions; resume from PROGRESS.md.

## Tasks (refined 2026-12-27; order: 9.5, 9.9, 9.6, 9.11, 9.10, 9.7, 9.8, 9.2, 9.1, 9.12, 9.13)

- [x] 9.1 AI Event Design Studio: `src/lib/ai/{index,gemini}.ts` (none | gemini, model from env), `src/core/concepts.ts`, `src/modules/concepts/*` (`assist.ts` asks, `reply.ts` checks the answer), `/account/design-studio`; no personal details, notice before image upload, Zod-validated reply, unknown services discarded, prices from the engine, real gallery images by tags, "AI-assisted idea", edit/save/use in the event builder, `settings.ai` limits with an owner screen
- [x] 9.2 Theme planner (no key, error, limit): options from the owner's themes (D-313), same save/use steps, no AI wording. Files: `src/modules/concepts/components/{studio,look-planner,look-editor}.tsx`
- [x] 9.3 Digital Menu Designer (`docs/wave/p7.md`): 6+ original templates, EN/BN/both, edit, preview, save, share, image export after fonts load, print/PDF. Files: `src/modules/designs/*`, `src/app/print/menu-card/*`
- [x] 9.4 Invitation Maker (`docs/wave/p7.md`): 8+ original templates, EN/BN, photo, share, image and PDF export; reply link and QR of an event on the card (`src/modules/guests/card.ts`). Files: `src/modules/designs/*`, `src/app/print/invitation/*`
- [x] 9.5 Guests and RSVP: `src/core/guests.ts`, `src/modules/guests/*`, `/account/events/[eventId]/guests`, the guest's page in `/r/[token]`; list, CSV, paste, groups, private links, statuses, check-in, confirmed count (draft, request or change request)
- [x] 9.6 Planning timeline: `src/core/planning.ts`, `src/modules/tasks/*`, `/account/events/[eventId]/timeline`, owner template under `/admin/settings`; generated tasks, own tasks, assign to family, auto-complete rules
- [x] 9.7 Food tasting: `src/core/tastings.ts`, `src/modules/tastings/*`, `/account/tastings`, `/admin/bookings/tastings`; request, approve/propose/decline, reminder, charge as payment, deduct setting (D-037)
- [x] 9.8 Compare services and vendors + Featured Vendors admin: approved and published only, public "from" prices or POR, availability on the chosen date, genuine reviews, preferred vendor into the enquiry. Files: `src/app/[locale]/(site)/compare/*`, `src/app/admin/(panel)/vendors/featured/*`, `src/modules/vendors/{public,public-profile,compare}.ts`
- [x] 9.9 Family: `src/core/family.ts`, `src/modules/family/*`, `/account/events/[eventId]` (overview, family), `/invite/[token]`; invites, permissions on the server, suggestions, comments, shared budget, shared menus, history, removal
- [x] 9.10 Event-day live tracker: relevant steps only, owner/assigned vendor updates with photo, corrections logged, 15 s polling, "Updated N minutes ago". Files: `src/modules/assignments/tracker.ts`, `src/app/api/poll/tracker/*`
- [x] 9.11 Reviews: submission after completion (once per booking), moderation (approve, hide with reason for low ratings, feature, reply; no editing), vendor feedback view; review request in the daily job (the tasting reminder comes with 9.7). Files: `src/modules/reviews/*`, `src/app/admin/reviews/*`
- [x] 9.12 Confirm Budget Optimizer, gallery and themes are complete; saved designs and invitations in Saved items.
- [x] 9.13 Tests: AI without key shows manual planner; AI replies with unknown services or prices rejected; Bengali conjuncts correct in exported images; view-only family member cannot edit via direct server call; journey J-01 through the review.

## Acceptance (§23)

- [x] All 12 work end to end. (`e2e/flows/{design-studio,design-idea,designs,guests-family,tastings,compare,bookings,event}.spec.ts`, `e2e/site/*`; ideas from AI only with a stand-in for Google)
- [x] (`tests/integration/design-studio.test.ts`, `e2e/flows/design-studio.spec.ts`) Removing the AI key shows the manual planner with no AI wording.
- [x] (`src/modules/concepts/reply.test.ts`) AI replies with unknown services or prices are rejected in tests.
- [x] Bengali conjuncts are correct in exported images. (`e2e/flows/designs.spec.ts`; the pictures were looked at)
- [x] A family member with view access cannot edit by calling the server directly. (`tests/integration/guests-family.test.ts`)
- [x] Phase gate (§0.3), see the log in `docs/PROGRESS.md`.

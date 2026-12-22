# Progress

| Phase | Name | Status | Date | Commit |
|---|---|---|---|---|
| 1 | Plan, foundation and brand | IN PROGRESS (1A done, awaiting approval) | 2026-12-22 | phase-1: planning documents (1A) |
| 2 | Accounts, roles and shells | NOT STARTED | | |
| 3 | Public website | NOT STARTED | | |
| 4 | Catalogue and pricing engine | NOT STARTED | | |
| 5 | Menu builder and packages | NOT STARTED | | |
| 6 | Event builder and customer panel | NOT STARTED | | |
| 7 | Quotations, bookings and vendor panel | NOT STARTED | | |
| 8 | Payments, expenses and accounts | NOT STARTED | | |
| 9 | Customer attraction features | NOT STARTED | | |
| 10 | Hardening, full testing and launch | NOT STARTED | | |

Status values: `NOT STARTED`, `IN PROGRESS`, `DONE` (phase gate passed, §0.3), `BLOCKED`.

## Current phase
Phase: 1
Done:
- 1A: planning files created and committed: `docs/ARCHITECTURE.md`, `docs/DATA-MODEL.md`, `docs/DESIGN-SYSTEM.md`, `docs/COVERAGE.md`, `docs/DECISIONS.md`, `docs/PROGRESS.md`, `docs/phases/phase-1.md` … `phase-10.md`, `CLAUDE.md`, `.claude/skills/phase/SKILL.md`.
- Package versions checked against the npm registry; pins recorded in D-002, D-003, D-004.
Next step: **STOP: wait for the user's approval of Part 1A** (the only planned approval stop, §23). After approval, record any answers to Q-1…Q-5 in `docs/DECISIONS.md`, then start task 1B.1 in `docs/phases/phase-1.md`.
Blocked by: user approval of 1A.

## Phase gate log
| Phase | lint | typecheck | test | build | e2e (360/768/1440, en/bn) | Notes |
|---|---|---|---|---|---|---|

## Known gaps
| Item | Reason | Planned phase |
|---|---|---|
| (none yet) | | |

## Measurements
| Date | What | Result |
|---|---|---|
| | Lighthouse mobile, landing (Phase 3) | |
| | Landing first-load JS / 3D bundle size (Phase 3) | |

## Waiting for the user
- Approval of Part 1A (summary given in chat on 2026-12-22).
- Answers to open questions Q-1 to Q-5 in `docs/DECISIONS.md` (booking number timing, project folder outside OneDrive, cancellation charge, GST scope, tasting charge accounting).
- Client confirmation of assumptions A-1 to A-7 (remind at the end of Phases 4, 7 and 8).
- Real photos in `assets/` (folders created in Phase 1B).
- Logo choice from `/admin/brand-preview` (after Phase 1C).
- Accounts and keys when needed: MongoDB Atlas (Phase 1B for a shared dev database; local memory server works for tests), Gmail app password or SMTP (Phase 2), Cloudinary (Phase 2), Gemini key (Phase 9, optional), hosting plan before launch (Vercel Pro or another host; Phase 10).

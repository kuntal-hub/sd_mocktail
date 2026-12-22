# Progress

| Phase | Name | Status | Date | Commit |
|---|---|---|---|---|
| 1 | Plan, foundation and brand | IN PROGRESS (1A approved; 1B running) | 2026-12-22 | phase-1: planning documents (1A) |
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
- 1A approved by the user on 2026-12-22. Q-1…Q-5 unanswered: build the recorded defaults.
- 1B.1 agent skills installed (`.claude/skills/gsap-*`, `threejs-*`, `frontend-design`).
- 1B.2–1B.13 and 1B.20 done: scaffold with exact pins (one mongodb 7.9.1, TypeScript 6.0.3), scripts, ESLint layer rules, env validation, limits, core utilities with tests, DB helpers, system and business modules, Vitest unit + integration projects on a memory replica set (89 tests), seed, coverage checker. Decisions D-076…D-079.
- 1B.14–1B.19 and 1B.21 done: translations (routing, `src/proxy.ts`, message files, key-parity test, formatters), storage interface with local provider and `/api/dev-storage`, email interface (console, SMTP, Resend), `/api/health`, `assets/` tree and README, Dockerfile and ignore files, Playwright (6 projects, console-error and horizontal-scroll checks, 30 smoke tests passing), `docs/SETUP.md`, `.env.example` (tested against the schema), start-up env validation, `pnpm db:local`. Decisions D-080…D-082.
- **Part 1B is complete.**
- 1C.1–1C.4 done: fonts (Anek Bangla `tnum` verified), tokens in `globals.css` with contrast and design-rule tests, three generated logo options with icons and share images (`pnpm brand:build`), `/admin` root layout and `/admin/brand-preview` (404 in production via the proxy). Decisions D-083, D-084.
- 1C.5–1C.6 done: alpona set (rosette, divider, corner, frame, meniscus edge, pour line) from original polar geometry; first illustration set (6 event types) with a plan for the rest (Phase 3 task 3.1b, Phase 4 task 4.5b).
- 1C.7 done: base UI components restyled to DESIGN-SYSTEM §6.1, plus the custom inputs, dialogs, table, stepper, timeline and states; `ui` message namespace in en and bn; new Vitest project `components` (jsdom) with 17 tests (D-085).
- 1C.8 done: PriceDisplay, PriceBreakdown, PriceSummaryBar shell, LanguageSwitch restyle; NumberCounter and useReducedMotion (D-086).
- 1C.9 done: motion helpers (GSAP set-up, Reveal, StaggerGroup, PageTransition, PourLineDraw, splitWords, in-view helpers, lazy ScrollTrigger) with tests; design rule against character splitting (D-087).
- 1C.10 done: component gallery at `/[locale]/dev/components` in both languages.
- 1C.11 done: gallery screenshots at 5 widths in en/bn, axe, touch-target, keyboard, tabular-digit and motion checks; three weakest things fixed (D-088).
Next step: Phase 1 acceptance in `docs/phases/phase-1.md`: clean-clone test following SETUP.md, then the §0.3 phase gate (lint, typecheck, test, build, e2e), gate-log row, Phase 1 DONE.
Blocked by: nothing.

## Phase gate log
| Phase | lint | typecheck | test | build | e2e (360/768/1440, en/bn) | Notes |
|---|---|---|---|---|---|---|

## Known gaps
| Item | Reason | Planned phase |
|---|---|---|
| Cloudinary storage provider | Built with signed uploads (D-081); `STORAGE_PROVIDER=cloudinary` stops with a clear message until then | 2 (task 2.11) |
| Docker image not built yet | Docker Desktop was not running during Phase 1; the Dockerfile is written | 10 (HOST-03) |

## Measurements
| Date | What | Result |
|---|---|---|
| | Lighthouse mobile, landing (Phase 3) | |
| | Landing first-load JS / 3D bundle size (Phase 3) | |

## Waiting for the user
- Answers to open questions Q-1 to Q-5 in `docs/DECISIONS.md` (booking number timing, project folder outside OneDrive, cancellation charge, GST scope, tasting charge accounting).
- Client confirmation of assumptions A-1 to A-7 (remind at the end of Phases 4, 7 and 8).
- Real photos in `assets/` (folders created in Phase 1B).
- Logo choice from `/admin/brand-preview` (after Phase 1C).
- Accounts and keys when needed: MongoDB Atlas (Phase 1B for a shared dev database; local memory server works for tests), Gmail app password or SMTP (Phase 2), Cloudinary (Phase 2), Gemini key (Phase 9, optional), hosting plan before launch (Vercel Pro or another host; Phase 10).

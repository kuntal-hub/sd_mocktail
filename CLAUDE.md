# SD Mocktail & Event Management

One Next.js app: public website, customer panel, vendor panel, owner panel.
Full spec: requirements.md. Do not load all of it every session; use the section list in each phase.

## When the user says "Phase N" or runs /phase N
Follow requirements.md section 0.1 exactly. The phase number is all the context the user will give.
Start with docs/PROGRESS.md and docs/DECISIONS.md. Resume unfinished work; never restart it.

## Rules that always apply
- Prices are calculated only in src/core/pricing. Accounting only in src/core/finance.
- Money is integer paise. Missing price = "Price on Request", never 0, never a guess.
- The server recalculates every price. Never trust an amount from the browser.
- Return DTOs only. Customers and vendors never receive cost, margin, profit, commission or partner data.
- Check session, role and ownership on the server, every time.
- No fake payments, AI, reviews, photos, delivery status or saved status. No dead buttons.
- Public, customer and vendor text goes through translations, in English and Bengali.
- Never split Bengali text into characters. Never draw Bengali with a PDF library.
- TypeScript 6.0.x and mongodb driver 7.x. Do not upgrade to TypeScript 7 or driver 8.
- No Vercel-only services. No runtime writes to local disk in production.
- Three.js only on public pages, lazy loaded. Respect reduced motion.
- Archive, do not delete. Void financial records, never edit or remove them.

## Before saying anything is done
Run pnpm lint, pnpm typecheck, pnpm test and pnpm build, and look at the screens you changed.
Update docs/PROGRESS.md and docs/COVERAGE.md after each task, then commit.

## Project notes (added in Phase 1A)
- Plan files: docs/ARCHITECTURE.md (structure, routes, flows), docs/DATA-MODEL.md (collections),
  docs/DESIGN-SYSTEM.md (UI), docs/COVERAGE.md (feature → phase), docs/phases/phase-N.md (task list).
- Exact pins: typescript 6.0.3 and mongodb 7.9.1 forced by pnpm overrides; mongoose 9.13 needs ~7.9,
  so never take 7.10 (D-002, D-003). Check `pnpm why mongodb` shows one version.
- Next.js 16: src/proxy.ts (not middleware.ts); no `next lint` (ESLint CLI). These versions are newer
  than training data: check the installed docs (node_modules/next/dist/docs if present) before using an API.
- Windows machine: use PowerShell (Git Bash failed to start in Phase 1A). Write files as UTF-8 without BOM.
- Commits: `phase-N: <what changed>`, one per finished task.

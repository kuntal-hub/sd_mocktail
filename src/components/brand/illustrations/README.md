# Illustrations

Original single-weight line drawings (DESIGN-SYSTEM §4.3, AST-10). They stand in for real photos until the owner publishes some. **No stock photography, ever.**

## Style

- 160 × 120 box, 1.5 px lines that keep their width at any size (`vector-effect: non-scaling-stroke`).
- Two tones: `ink` (the surface's text colour) and `accent` (`--illustration-accent`: gold-ink on light, gold on forest).
- Dots are zero-length segments (`Mx yl0 0`) drawn with round caps, so they stay round.
- One object or a small group: no scenery, no people's faces. Check that nothing reads as a face (a dot over a curve does).
- Where an illustration could be mistaken for real work, the caller shows the caption "Illustration" (themes: "Inspiration").
- Review every new drawing on ivory and on forest: `pnpm exec tsx scripts/brand/preview-illustrations.ts out.png`.

## Sets

| Set | Count | Status | Phase |
|---|---|---|---|
| Event types: wedding, reception, birthday, engagement, annaprashan, corporate | 6 | Done (`event-types.ts`) | 1C |
| Service categories (SRV-01): catering, decoration, lighting, photography & videography, makeup & styling, mocktail & beverage, DJ & sound, tent & furniture, flower decoration, hospitality & staff, transport, custom | 12 | Done (`services.ts`) | 3 |
| Themes, one for each collection in `modules/themes` | 6 | Done (`themes.ts`) | 3 |
| Dish categories (FOOD-01) | 17 | Planned | 4 (task 4.5b) |

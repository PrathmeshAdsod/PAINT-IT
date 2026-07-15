# Testing

## Commands

```powershell
npm run type-check
npm run lint
npm test
npm run build
npm audit
```

`npm run check` runs type-check, lint, all tests, and build.

## Current automated result

- 8 test files passed.
- 27 tests passed across scoring, aggregation, exact ownership maps, UGC serialization, daily IDs, schemas, and geometry.
- TypeScript passed.
- ESLint passed.
- Production Vite build passed.
- npm audit passed with 0 vulnerabilities.

## Unit matrix

- Hybrid weights sum to one and preserve small-region influence.
- Exact palette matching.
- Time boundaries and 0.70 floor.
- 0/1/2 peek multipliers.
- Perfect bonus and documented maximum.
- Collective vote count, perfect recall, deterministic ties.
- Seven fixture schema validation.
- Submission rejection for invalid time/peek/assignments.

## Geometry matrix

- Five stable closed components.
- Open gap rejection without silent repair.
- Endpoint snapping inside/outside 10px.
- Boundary contour tracing and centroid touchability.
- Runtime ownership-map acquisition and bounded 8px outline tolerance through shared functions.

Additional golden fixtures to add before a broad public launch: nested region, self-intersection, boundary-touching region, 16-component maximum, antialiased 1px gap, and a highly concave region.

## Integration playtest matrix

Run in Devvit playtest with two accounts:

1. Load official challenge → start → flash → drain → paint → peek → submit.
2. Retry identical idempotency key; result and totals remain unchanged.
3. Repeat ranked attempt; only the first changes votes/leaderboard.
4. Practice attempt; no ranked mutation.
5. Draw → detect → color → serialize/test → publish → second account plays exact version.
6. Hide/remove post through normal moderation; stored aggregate remains coherent.
7. Force scheduler delay; reveal read and scheduled reveal are byte-equivalent.
8. Simulate Redis quota/write failure; read-only play remains available and submit reports retry.

## Browser/E2E matrix

- 320×700, 390×844, 430×932, 768×1024, and desktop Reddit width.
- Touch, mouse, keyboard focus.
- Drag paint and tap paint.
- Incomplete submission warning.
- Reset cancel/confirm/undo.
- Offline submit/retry and refresh draft restore.
- Reduced motion.
- Empty reveal and one-player reveal.
- Creator invalid gap and tiny region.
- No console errors or horizontal overflow.

## Performance

- Confirm feed preview does not load Phaser chunk.
- Record first interaction and expanded-game load on a mid-range phone.
- Maintain responsive input near 60 FPS; accept 30 FPS fallback without logic drift.
- Repeat 20 rounds and confirm only one Phaser canvas exists at a time.
- Confirm particle/tween objects return to baseline after animation.
- Inspect JS bundle: gameplay/creator code must remain lazy chunks.

## Visual regression states

Feed, home, flash, drain, blank repaint, partial repaint, missing warning, result, creator draw/detect/color/test/publish, reveal empty/nonempty, archive, loading, confirmation, and retry.

Visual acceptance is recorded in `design-qa.md` with source and implementation screenshots at the same viewport.

## Release gates

P0/P1 visual or functional failures block release. P2 responsive/accessibility issues block release. P3 decorative polish may be documented. Reddit upload and Devpost submission require a clean `npm run check`, clean audit, real two-account playtest, public demo verification, and no fake metrics.

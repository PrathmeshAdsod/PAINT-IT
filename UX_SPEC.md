# UX specification

## Visual tokens

- Environment: ink navy `#071321`, raised navy `#0d1e32`.
- Canvas: warm paper `#f4ead4`, charcoal `#2e3032`.
- Actions: green `#408b5c`; achievement/daily: gold `#f2bd4f`; collective reveal: purple `#8158bd`.
- Display font: Kalam. UI font: Nunito Sans.
- UI radii: 10–22px; paper art corners remain smaller and tactile.
- Shadows create paper depth. No generic glass panels or decorative CSS gradients.

## Feed preview

One screen communicates the game: PAINT-IT mark, “Memorize the colors,” 4/6/3-second glimpse, region count, authored artwork, and one gold Play CTA. It expands to the `game` entrypoint.

States: default, keyboard focus, expand request failure handled by Reddit shell.

## Home

Desktop uses a two-column authored hero; mobile places the art first. Primary action is Play Today's Memory. Create and Archive are secondary. The three-step explanation and collective hook appear below, outside the immediate play decision.

## Solver

Header: exit, challenge name, timer. Canvas remains dominant. Palette is below the canvas on all mobile widths; action row is Undo, Peek, Submit.

- Loading: “Preparing the paper,” no attempt consumed if start fails.
- Flash: full-color art, duration by difficulty, no painting controls active.
- Drain: 760ms grayscale/color-loss transition; 140ms crossfade in reduced motion.
- Paint: grayscale paper with assigned region color overlays. Tap paint then region; drag paint to region also works.
- Invalid tap: small camera feedback only; no guessed distant region.
- Peek: full color for one second, timer continues, remaining count visible.
- Missing submit: count shown and first unpainted region outlined gold.
- Submit: controls disabled; retry message preserves assignments.
- Reset: custom confirmation, and reset remains undoable.

Touch targets are at least 40px at the narrowest supported viewport; primary controls target 44–48px.

## Results

Answer first: accuracy, score, grade, time, peeks. Original and reconstruction follow, then up to three missed region names and a real sample statement. One primary action continues to collective reveal. No fabricated rank appears.

## Collective reveal

Original and community reconstruction share equal visual weight. Sample zero shows an honest empty state. Nonzero samples show only collective accuracy, perfect recall, first memories, consensus, most-forgotten region, and most-confused color pair.

## Creator Studio

Five-step progress indicator:

1. Draw — pencil, eraser, undo, redo, clear/sample, autosave.
2. Find regions — raster flood-fill; gaps, tiny regions, and out-of-range counts block progression.
3. Color — six fitted paint targets with usage count; all regions required.
4. Test — challenge is JSON serialized and runtime-validated before render; centroid touchability and palette size checked.
5. Publish — SHA-256 verified immutable payload; local mode clearly says it did not create a Reddit post.

Drafts save after 250ms of inactivity. Geometry becomes logically locked after detection; returning to Draw invalidates the region/color/test sequence.

## Archive/practice

Seven official daily configurations are listed with difficulty and prompt. Practice attempts use the same mechanics and scoring but never write ranked/collective state.

## Responsive layout

- 320–760px: full-height solver, square canvas limited by action/palette space, fitted six-color row, no horizontal scrolling.
- 761–1180px: centered solver up to 760px; home/reveal/creator use wider grids.
- Creator tool rail and canvas remain side-by-side on mobile; supporting panels move below.
- Safe-area bottom padding protects the action row.

## Accessibility

- Semantic buttons/figures/headings and descriptive `aria-label`s.
- Keyboard focus rings with high contrast.
- Palette exposes color name, numeric marker, selected state, and count; gameplay does not rely on hue alone.
- High-contrast outlines and exact palette choices.
- System reduced-motion detected on first load and user-toggleable.
- No rapid flashing, autoplay sound, notification, camera, microphone, or image upload.
- Error messages explain recovery in plain language.

## Motion timing

- Reference: 3/4/6 seconds by difficulty.
- Drain: 760ms; 140ms reduced motion.
- Paint splash/fill: 340ms; 80ms reduced motion.
- Peek: 1000ms.
- Hover/selection: 140–160ms.

Every motion communicates state and never changes scoring or geometry.

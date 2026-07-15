# Contributing

1. Use Node.js `22.2.0+` and run `npm install`.
2. Create a focused branch; do not commit `.devvit` tokens, cookies, test-user data, or generated playtest URLs containing private context.
3. Keep shared mechanics deterministic and free of browser/server-only dependencies.
4. Add golden tests for any scoring, aggregation, timing, tie, region, or validation change.
5. Preserve published challenge immutability. A geometry change requires a new challenge version.
6. Run `npm run check` before opening a pull request.
7. Include mobile screenshots for visible changes and update `design-qa.md` when a reference-driven screen changes.

Bug reports should include the route/screen, viewport, input method, expected behavior, actual behavior, and reproduction steps. Do not include Reddit credentials or private user data.

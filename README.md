# PAINT-IT

**Draw it. Flash it. See what Reddit remembers.**

PAINT-IT is a collective-memory game built for Reddit Interactive Posts. A player sees a colorful segmented doodle for a few seconds, repaints it from memory, and contributes their first completed attempt to a delayed community reconstruction. Creators can also draw, validate, color, test, and publish their own memory challenges.

This is not a paint-by-number game. It is a playable experiment about what a community remembers together.

## Table of contents

- [Why it is fun](#why-it-is-fun)
- [What is implemented](#what-is-implemented)
- [How the game stays fair](#how-the-game-stays-fair)
- [Architecture](#architecture)
- [Technology](#technology)
- [Run it locally](#run-it-locally)
- [Test it](#test-it)
- [Deploy to Reddit](#deploy-to-reddit)
- [Documentation](#documentation)
- [Known limitations](#known-limitations)
- [License and attribution](#license-and-attribution)

## Why it is fun

- The reference disappears quickly, so every color becomes a small memory decision.
- Two limited peeks create a meaningful accuracy-versus-confidence trade-off.
- Only the first ranked completion contributes to the collective image.
- The reveal shows real consensus, forgotten regions, and color confusion without fabricated players.
- A seven-day official rotation works before community content exists.
- Creator Studio turns ordinary Redditors into puzzle makers while blocking invalid geometry.

## What is implemented

- Fast in-feed preview and expanded Devvit Web experience.
- Mobile-first splash, timed reference flash, color-drain transition, repaint, results, archive, and collective reveal.
- Phaser-powered hit testing against one exact serialized pixel-ownership map, mask-safe fills, camera feedback, tap input, and drag-to-paint support.
- Undo, reset confirmation, two one-second peeks, incomplete-region focus, retry-safe submission, and reduced motion.
- Server-issued attempts, server elapsed time, server-recomputed score, idempotency, first-attempt uniqueness, Redis votes, leaderboards, and scheduled/lazy reveal finalization.
- Creator pencil/eraser, undo/redo, local plus authenticated server drafts, endpoint snapping, path simplification, flood-fill region detection, 5–16 region enforcement, minimum touch area, color assignment, a mandatory full solver playtest, SHA-256 integrity, retry-safe immutable publication, and app-created Interactive Posts.
- Challenge reporting, moderator hide controls, creator cooldowns, and hidden-challenge enforcement.
- Seven distinct original daily scenes, date-scoped daily aggregates, and honest empty/small-sample states.
- 27 automated tests covering scoring, aggregation, ownership maps, UGC serialization, daily occurrence IDs, schemas, and geometry.

## How the game stays fair

The client never decides a ranked score. The server reloads the immutable challenge, validates every palette index, uses its own attempt timestamp and peek count, and applies formula `score-v1`.

Region weight:

```text
w_i = 0.65 × (area_i / total_area) + 0.35 × (1 / region_count)
```

Final score:

```text
accuracy = Σ(w_i × exact_palette_match_i)
time = 0.70 + 0.30 × max(0, 1 - elapsed_seconds / 60)
score = round(1000 × accuracy^1.6 × time × peek_multiplier) + perfect_bonus
```

See [MATH_AND_MECHANICS.md](./MATH_AND_MECHANICS.md) for worked examples and edge cases.

## Architecture

- `src/client`: React shell, responsive screens, Creator Studio, and lazy-loaded Phaser canvas.
- `src/server`: Hono endpoints running in Devvit's Node 22 serverless runtime.
- `src/shared`: runtime schemas, immutable challenge fixtures, scoring, aggregation, and geometry algorithms used by both sides.
- `public/assets`: production artwork generated specifically for PAINT-IT.
- `design-references`: supplied visual references retained for fidelity and QA.

The feed preview does not load Phaser. The expanded game lazy-loads gameplay and creator code only when needed.

## Technology

- Devvit Web `0.13.8`
- React `19.2.7`
- Phaser `4.2.1`
- Vite `8.1.4`
- TypeScript `6.0.3` with strict project references
- Hono `4.12.28`
- Zod `4.4.3`
- Vitest `4.1.10`
- Tabler Icons and packaged Kalam/Nunito Sans fonts

## Run it locally

Prerequisite: Node.js `22.2.0` or newer.

```powershell
npm install
npm run dev
```

Open the local Vite URL printed by the command. Local mode uses deterministic in-browser fallbacks when Reddit context is unavailable.

## Test it

```powershell
npm run type-check
npm run lint
npm test
npm run build
```

Or run the entire release gate:

```powershell
npm run check
```

## Deploy to Reddit

Reddit credentials and app ownership are intentionally not stored in this repository.

```powershell
npm run login
npm run dev:reddit
npm run deploy
npm run launch
```

Follow [SETUP.md](./SETUP.md) before using these commands. `launch` submits the uploaded app for Reddit review; it does not bypass review or create a Devpost entry.

## Documentation

- [SETUP.md](./SETUP.md) — clean-machine setup, Reddit playtest, publication, troubleshooting, submission links, and recovery.
- [ARCHITECTURE.md](./ARCHITECTURE.md) — boundaries, state flow, Redis keys, concurrency, security, and scheduling.
- [UX_SPEC.md](./UX_SPEC.md) — screens, responsive behavior, motion, states, and accessibility.
- [MATH_AND_MECHANICS.md](./MATH_AND_MECHANICS.md) — formulas, examples, timing, collective memory, and anti-cheat boundaries.
- [TESTING.md](./TESTING.md) — automated/manual matrix and release gates.
- [RISK_REGISTER.md](./RISK_REGISTER.md) — blockers, mitigations, tests, and residual risks.
- [RESEARCH.md](./RESEARCH.md) — current official sources and verified platform decisions.
- [SUBMISSION.md](./SUBMISSION.md) — Devpost copy, placeholders, and a 60-second demo plan.

## Known limitations

- Reddit app registration, playtest installation, public post creation, and App Review require the owner's Reddit account and cannot be completed from a credential-free repository.
- Local preview simulates a single real first attempt; cross-user Redis concurrency is exercised only inside Reddit playtest/production context.
- Live Reddit verification still requires a two-account playtest so real Redis concurrency, moderator menus, post creation, and app installation context can be observed with owner credentials.
- User-attributed post creation is not used. Community challenge posts are created by the installed app through the supported `reddit.submitCustomPost()` flow.

## License and attribution

Code is available under the BSD 3-Clause License in [LICENSE](./LICENSE). The seven official segmented scenes are original repository-native vector fixtures; the supplied design boards remain reference-only. UI icons are from [Tabler Icons](https://tabler.io/icons) under the MIT license. Kalam and Nunito Sans are distributed through Fontsource under their upstream font licenses. Reddit and Devvit names remain trademarks of Reddit, Inc.

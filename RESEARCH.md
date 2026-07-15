# Research and verified decisions

Verified on **2026-07-15 (IST)**. Official documentation is the source of truth; implementation avoids deprecated Devvit Blocks APIs.

## Official sources consulted

- [Hackathon overview](https://redditgameswithahook.devpost.com/) — required Devvit Web Interactive Post, community/retention focus, judging criteria, prizes, public demo-post requirement, and deadline.
- [Official rules](https://redditgameswithahook.devpost.com/rules) — submission period and eligibility.
- [Devvit quickstart](https://developers.reddit.com/docs/quickstart) — Node `22.2.0+`, React template, `npm run dev`, playtest behavior, and launch flow.
- [Devvit Web overview](https://developers.reddit.com/docs/capabilities/devvit-web/devvit_web_overview) — standard web client/server split and serverless limitations.
- [Interactive Posts overview](https://developers.reddit.com/docs/capabilities/interactive-posts/interactive_posts_overview) — `reddit.submitCustomPost()`, entrypoints, and 2KB Post Data.
- [Devvit configuration](https://developers.reddit.com/docs/capabilities/devvit-web/devvit_web_configuration) — `devvit.json`, app-name rules, and CommonJS server entry.
- [Redis](https://developers.reddit.com/docs/capabilities/server/redis) — supported structures, transactions, quota behavior, 500MB installation storage, 5MB request size, and conservative 20-transaction concurrency cap.
- [Scheduler](https://developers.reddit.com/docs/capabilities/server/scheduler) — declared `/internal/...` tasks, cron syntax, one-off/recurring jobs, and limits.
- [Games on Reddit](https://developers.reddit.com/docs/introduction/intro-games) and [community game best practices](https://developers.reddit.com/docs/guides/best-practices/community_games) — mobile, community, and return-loop expectations.
- [Devvit Rules](https://developers.reddit.com/docs/devvit_rules) and [launch guide](https://developers.reddit.com/docs/guides/launch/launch-guide) — review and launch responsibilities.
- [Official React template](https://github.com/reddit/devvit-template-react) and [official Phaser template](https://github.com/reddit/devvit-template-phaser) — current project layout and package compatibility.
- [Phaser documentation](https://docs.phaser.io/) — scale manager, Graphics, input, cameras, and tweens.
- npm registry metadata for the exact versions recorded below.

## Hackathon timing

Devpost currently lists **July 15, 2026 at 6:00pm PDT**, which is **July 16, 2026 at 6:30am IST**. The original prompt's UTC/IST conversion is correct.

## Selected versions

The official templates were updated May 2026 and pinned Devvit `0.13.7`, React `19.2.7`, Vite `8.1.3`, TypeScript `6.0.3`, and Phaser `4.2.0`. npm verification showed compatible patch releases, so this project uses Devvit `0.13.8`, Phaser `4.2.1`, and Vite `8.1.4`, while retaining the template's React/TypeScript major-minor choices. Node `22.2+` is required; local verification used Node `24.13.0`.

## Platform constraints that changed the design

- Interactive Posts use `devvit.json` HTML entrypoints and `reddit.submitCustomPost()`. No `Devvit.addCustomPostType`, Blocks preview, external OAuth, or invented post API is used.
- Post Data is limited to 2KB, so posts carry only a challenge ID. Immutable challenge payloads, attempts, votes, and reveals live in Redis.
- Redis is installation-scoped, stateless requests may run concurrently, and no plain list/set type is available. The app uses hashes, sorted sets, atomic `hSetNX`/increments, and idempotency records.
- Scheduler delivery can be delayed. A 15-minute recurring task finalizes due reveals, while the reveal read endpoint computes the same deterministic result as a lazy fallback.
- Serverless endpoints cannot keep sockets or streaming connections. PAINT-IT uses request/response endpoints only.
- User Actions require additional review and opt-in. Creator challenge posts therefore use the supported app-authored custom-post flow.
- No storage limit is guessed: 500MB per installation and 5MB per request are documented. Creator payloads are additionally capped at 220KB by application schema.

## Name search

The exact phrase “Paint It” is used by several unrelated older games, and a Devvit listing named `paint-it--all` exists. No exact verified listing for the chosen slug `paint-it-memory` appeared in the search, but final availability is determined only when the owner registers the app. The product brand remains **PAINT-IT** as requested; `paint-it-memory` is the technical slug. This is a discoverability concern, not a legal clearance. Formal trademark clearance was not performed.

## Security and dependency findings

`npm audit` initially reported a transitive `tmp` vulnerability through the Devvit CLI. A package override to `tmp@0.2.7` removes the vulnerable version without replacing the official Devvit toolchain. Final result: **0 known npm vulnerabilities**.

## Unresolved/manual constraints

- App slug ownership, Reddit login, subreddit installation, live Redis behavior, app listing, review approval, and the public demo post require the owner's Reddit account.
- Cross-user concurrency and scheduler delivery must be smoke-tested in a real Devvit playtest even though deterministic and atomic code paths are unit-tested locally.
- App Review may request content or moderation changes; those requirements cannot be predicted or bypassed.

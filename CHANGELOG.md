# Changelog

## 0.2.0 — 2026-07-15

- Replaced overlapping polygon-first acquisition and approximate fills with one validated, non-overlapping pixel-ownership map used for hit testing, rendering, completion, touchability, and score area.
- Made incomplete submissions deterministic, reused stable idempotency keys, grouped first-attempt votes and leaderboard writes in one watched Redis transaction, and version-scoped every aggregate/reveal key.
- Completed Creator Studio with local plus authenticated drafts, a mandatory end-to-end solver playtest, exact tested-payload publication, retry-safe post creation, community archive/playback, reports, and moderator hiding.
- Added seven distinct original daily scenes with date-scoped occurrences and a unified official/community reveal queue.
- Added ownership, mechanics, UGC lifecycle, and daily-occurrence regressions; the release gate now covers 27 automated tests, type-check, lint, build, dependency audit, and browser E2E.

## 0.1.0 — 2026-07-15

- Built the complete Devvit Web + React + Phaser PAINT-IT experience.
- Added official daily play, practice archive, Creator Studio, results, and collective reveal.
- Added server-authoritative scoring, idempotency, first-attempt aggregation, scheduling, moderation-safe constrained UGC, and SHA-256 challenge integrity.
- Added seven curated daily configurations, automated math/geometry/schema tests, responsive UI, reduced motion, and complete release documentation.

# Architecture

## System boundary

```mermaid
flowchart LR
  Feed["Inline feed entry"] --> Expanded["Expanded React shell"]
  Expanded --> Phaser["Lazy Phaser paint canvas"]
  Expanded --> Creator["Creator Studio"]
  Phaser --> API["Hono /api endpoints"]
  Creator --> API
  API --> Redis["Devvit Redis"]
  API --> Reddit["reddit.submitCustomPost"]
  Scheduler["15-minute Devvit task"] --> API
  Shared["Schemas, scoring, geometry, aggregation"] --> Expanded
  Shared --> API
```

The inline entry loads React, fonts, icons, and a static challenge fixture—not Phaser. Expanded routes lazy-load Phaser and Creator Studio.

## Client

- `game.tsx`: navigation between home, ranked/practice play, creator, reveal, and archive.
- `GameFlow.tsx`: attempt state machine: loading → flash → drain → paint/peek → submit → result.
- `PaintCanvas.tsx`: Phaser lifecycle, deterministic pixel-ownership hit testing, exact ownership-mask fills, touch/mouse input, drag drop, reduced-motion path, and focus highlight.
- `CreatorStudio.tsx`: vector strokes, eraser, history, local/server autosave, rasterization, flood-fill detection, color assignment, serialization, mandatory solver playtest, and retry-safe publication.
- `RevealScreen.tsx`: original/collective comparison and honest insights.
- `api.ts`: server transport plus an intentionally scoped local-development simulation; production failures stay visible and retryable.

## Server

- `/api/init`: identity, the post-bound community challenge or date-scoped daily challenge, and sample size.
- `/api/attempt/start`: server ID/timestamp and immutable challenge version.
- `/api/attempt/:id/peek`: server-enforced maximum of two.
- `/api/attempt/submit`: validation, server time, scoring, idempotency, first-attempt claim, vote increments, perfect counter, leaderboard.
- `/api/reveal/:id`: read/finalize deterministic reveal.
- `/api/creator/publish`: sanitize, SHA-256 verification, exact ownership validation, immutable `hSetNX`, retry-safe post lock, custom-post creation.
- `/internal/menu/*`: moderator post creation.
- `/internal/scheduler/finalize-reveals`: bounded scheduled finalization.

## Shared state flow

```mermaid
sequenceDiagram
  participant P as Player
  participant C as Client
  participant S as Devvit server
  participant R as Redis
  P->>C: Play
  C->>S: Start challenge/version
  S->>R: Store expiring attempt
  S-->>C: attempt ID + immutable challenge
  C-->>P: Flash, drain, repaint
  C->>S: Peek (0–2)
  S->>R: Update authoritative peek count
  C->>S: Submit assignments + idempotency key
  S->>R: Read attempt/challenge
  S->>S: Validate and recompute score
  S->>R: WATCH first-attempt key and queue votes/rank atomically
  R-->>S: first or repeat
  S->>R: Atomic counters and leaderboard if first
  S-->>C: Result
```

## Storage choices and limits

Official Redis documentation states 500MB per installation and 5MB per request. Post Data is limited to 2KB. Therefore:

- Post Data: challenge ID only.
- Challenge versions: `paint-it:challenges` hash; application cap 220KB serialized input.
- Attempts: `paint-it:attempt:{uuid}` string, two-hour TTL.
- Idempotency: `paint-it:idempotency` hash.
- First attempts: `paint-it:first:{challenge}:v{version}` hash keyed by user ID.
- Region votes: `paint-it:votes:{challenge}:v{version}` hash field `region:color`.
- Leaderboard: `paint-it:leaderboard:{challenge}` sorted set.
- Sample/perfect counts: numeric strings.
- Final reveal: immutable JSON string.

Creator drawings start as normalized vector strokes. Published runtime geometry stores bounded contours for outlines plus a run-length encoded 480×480 ownership map. That map is the single source for acquisition, fill, completion, touchability metadata, and score area. A future larger asset format should use `redisCompressed` without mixing clients on one key.

## Concurrency and idempotency

First-attempt ownership, every region vote, the mistake signature, sample/perfect counters, and the leaderboard write execute in one watched Redis transaction. A competing submission retries the transaction and cannot partially update collective state. Submit idempotency is checked before mutation and the stable client idempotency key returns the original result on retry.

Reveal finalization is a pure function of immutable challenge data and vote counters. Scheduled and read-triggered paths use the same function, so retry order cannot change the image.

## Region encoding

Official and creator challenges serialize one non-overlapping pixel-ownership map. Official contours are rasterized deterministically; when authored contours overlap, the smallest-area detail owns the pixel. Creator regions come directly from 4-connected flood-fill components. Contours remain useful for outlines and diagnostics, but pointer acquisition, fills, completion counts, and score weights all use the ownership map. Runtime assignment persists palette indexes only; animation state is never stored.

## Phaser/React boundary

React owns screens, accessibility, controls, forms, and authoritative client state. Phaser owns the interactive art surface, scaled input, ownership-mask fills, camera feedback, and lifecycle cleanup. React sends assignments through Phaser's game event emitter; Phaser returns only a region index. The shared ownership decoder validates the same map on client and server.

## Scheduling

`devvit.json` declares one recurring task every 15 minutes. It finalizes a bounded set of due official reveals. Reads compute the same reveal when the scheduled result is absent, preventing permanent scheduler failure. Daily post publication remains a moderator action to avoid duplicate autonomous posts before live playtest validates installation behavior.

## Security boundaries

- Zod validates all external payloads.
- Client assignments, time, peeks, score, identity, title, and geometry are untrusted.
- Server time and stored peek count drive score.
- SHA-256 binds the tested creator payload to publication.
- Published challenge hash fields are immutable.
- Titles are length-limited and restricted to a safe character set.
- No secret is bundled in the client or repository.
- Logs contain IDs and safe error context, not tokens or personal content.

## Performance

- Feed and expanded entrypoints build separately.
- Phaser/creator modules load on demand.
- 5–16 regions, 128 contour points per region, and one bounded 480×480 ownership map constrain rendering and hit testing.
- Region alpha tweens and the Phaser game are destroyed on unmount; no unbounded particles or physics bodies exist.
- Pointer samples are distance-throttled and paths simplified.
- No continuous physics simulation or unbounded emitter exists.

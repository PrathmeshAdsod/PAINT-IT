# Devpost submission draft

Replace every bracketed placeholder before submitting.

## Project title

PAINT-IT — What Reddit Remembers

## Tagline

Draw it. Flash it. See what Reddit remembers.

## Links

- Reddit app listing: `[PASTE DEVELOPERS.REDDIT.COM APP URL]`
- Public subreddit: `[PASTE PUBLIC SUBREDDIT URL]`
- Public demo post: `[PASTE PUBLIC INTERACTIVE POST URL]`
- Source repository: `[PASTE PUBLIC REPOSITORY URL IF USED]`
- Optional demo video: `[PASTE VIDEO URL]`
- Team Reddit usernames: `[u/USERNAME, ...]`

## Elevator pitch

PAINT-IT is a playable collective-memory experiment. One Redditor creates a colorful segmented doodle. Everyone else sees it for only a few seconds and repaints it from memory. Every user's first completed attempt contributes to a delayed community reconstruction, revealing which colors survived, which regions everyone forgot, and which mistake became a shared inside joke.

## Inspiration

Memory is social and imperfect. Two people can see the same image and carry away different colors, emphasis, and emotional details. Reddit is uniquely good at turning those differences into conversation. We wanted a game where the community does not merely compare scores—their honest mistakes create the final artifact.

## What it does

Players open today's Interactive Post, memorize an illustrated scene, watch its colors drain away, then tap or drag paint onto every region. Two limited peeks trade score for certainty. PAINT-IT scores exact color recall with hybrid area/equal-region weighting so neither giant shapes nor tiny details dominate.

Only the first ranked completion per user contributes to the collective memory. At reveal time, the app reconstructs each region from real votes, marks ties, measures consensus, finds the most-forgotten region and most-confused colors, and shows the actual sample size.

Creator Studio lets Redditors draw with constrained charcoal strokes, detects closed regions with raster flood-fill, blocks gaps/tiny regions, assigns a safe six-color palette, reloads the serialized puzzle for a technical playability test, signs it with SHA-256, and publishes an immutable Interactive Post.

## How we built it

- Devvit Web Interactive Posts with separate inline and expanded entrypoints.
- React for navigation, results, reveal, forms, accessibility, and Creator Studio.
- Phaser for scaled pointer input, region fills, splash tweens, camera feedback, and lifecycle-managed game rendering.
- Hono server routes in Devvit's Node 22 runtime.
- Redis hashes/sorted sets for attempts, idempotency, unique first attempts, votes, leaderboards, and reveals.
- Zod runtime validation and shared TypeScript scoring/geometry modules.
- A 480×480 vector-to-raster creator pipeline with edge flood-fill, 4-connected components, minimum-area validation, contour tracing, and endpoint snapping.
- A deterministic scheduler plus lazy reveal fallback.

**Phaser is materially used in the submitted game: yes.**

## Challenges encountered

The hard problem was not painting pixels; it was guaranteeing that creator drawings remained playable. A one-pixel gap can turn the whole canvas into “outside,” and a technically closed region can still be impossible to tap on a phone. We chose conservative validation and refused to silently repair a creator's geometry.

The second challenge was fair social aggregation. Duplicate retries, practice attempts, and repeat ranked plays cannot inflate the collective image. Server-issued attempts, idempotency keys, an atomic first-attempt claim, and shared deterministic math keep the reveal auditable.

## Accomplishments

- A judge can understand and complete the mobile game without verbal explanation.
- The same pure formulas drive server score, tests, and collective accuracy.
- Creator content is constrained without removing authorship.
- Empty and one-player communities work honestly; no fake people, ranks, or percentages appear.
- Feed preview stays light because Phaser and Creator Studio load only after expansion.
- 27 automated tests, strict type-check, lint, production build, and dependency audit pass.

## Lessons learned

Cosmetic motion should communicate state but never own truth. Phaser makes the colors feel alive; shared geometry and server state decide what actually happened. We also learned that “Reddit-y” is not surface branding—it is designing a result that becomes more interesting because many real people participated.

## What is next

- More original official illustration packs while preserving the tested region contract.
- Creator version history and explicit fork/update workflows; authenticated server draft sync is already implemented.
- Live contention and failure-injection verification of the watched first-attempt transaction.
- Moderator report dashboard and live publishing cooldown tuning.
- Weekly themed reveals driven by subreddit culture, not a currency economy.

## Built With

Devvit Web, Interactive Posts, Reddit API, Devvit Redis, Devvit Scheduler, TypeScript, React, Phaser, Vite, Hono, Zod, Vitest, Tabler Icons, Fontsource.

## 60-second demo storyboard

1. **0–5s:** Scroll to the PAINT-IT feed card. Voice: “What if Reddit could see what a community remembers?”
2. **5–12s:** Tap Play; full-color whale village appears. “You get a few seconds.”
3. **12–25s:** Colors drain. Tap/drag three paints, use one peek, finish and submit. “Repaint the scene—peeks cost score.”
4. **25–34s:** Results: accuracy, time, original versus memory, top misses. “The server scores your exact first attempt.”
5. **34–43s:** Community reveal comparison and forgotten/confused insights. “Every honest mistake builds tomorrow's collective image.”
6. **43–55s:** Creator Studio: draw, detect regions, color, run validation. “Anyone can make a safe, playable memory challenge.”
7. **55–60s:** Home tagline and reveal countdown. “PAINT-IT: draw it, flash it, see what Reddit remembers.”

## Judge walkthrough under 90 seconds

Open the public demo post on a phone-width viewport. Play the official challenge, intentionally swap one color, submit, inspect the result, then open Collective Reveal. Return home, open Creator Studio, load the sample sketch, detect regions, color each region, and run validation. Point out that local/sample stats are never fabricated and that a live creator Publish creates an immutable app-authored Interactive Post.

## Final submission checklist

- [ ] Joined the Devpost hackathon.
- [ ] All team Reddit usernames added.
- [ ] App listing public and linked.
- [ ] Public subreddit and demo post linked.
- [ ] Demo post tested logged out/second account.
- [ ] Phaser usage confirmed.
- [ ] `npm run check` and `npm audit` green from clean checkout.
- [ ] Placeholder text removed.
- [ ] Optional feedback form submitted if desired.
- [ ] Submission completed before July 15, 2026 6:00pm PDT / July 16 6:30am IST.

# PAINT-IT setup and deployment

This guide starts from a clean machine and separates local browser development from a real Reddit playtest.

## 1. Supported operating systems

Windows 11 PowerShell, current macOS, and current mainstream Linux distributions are supported by Node and Devvit. Commands below use PowerShell syntax but contain no shell-specific environment-variable setup.

## 2. Required software

- Git.
- Node.js `22.2.0` or newer. Devvit production uses Node 22. Local verification used `24.13.0`.
- npm `10+` (the repository lockfile was generated with npm `11.6.2`).
- A modern Chromium, Firefox, or Safari browser for local UI checks.
- A Reddit account connected to [Reddit for Developers](https://developers.reddit.com/).

Verify:

```powershell
node --version
npm --version
git --version
```

## 3. Devvit CLI

The officially compatible CLI is already a project dependency. Do not install an unrelated global version.

```powershell
npm install
npx devvit --version
```

Expected project version: `0.13.8`.

## 4. Reddit developer prerequisites

1. Sign in to [developers.reddit.com](https://developers.reddit.com/).
2. Connect the Reddit account that will own the app.
3. Register an app using the current React/Phaser-capable Devvit Web flow.
4. Prefer slug `paint-it-memory`. If unavailable, choose a 3–16 character lowercase slug and update `name` in `devvit.json` to exactly match it.
5. Use a Reddit account allowed to create and moderate a test community.

No traditional Reddit client ID, client secret, or OAuth refresh token is required.

## 5. Authenticate

```powershell
npm run login
```

The browser-based flow stores a Devvit authentication token outside the repository. Success identifies the logged-in Reddit username. Never copy that token into `.env`, source code, screenshots, or Devpost.

## 6. Clone and install

```powershell
git clone <YOUR_REPOSITORY_URL> PAINT-IT
cd PAINT-IT
npm install
```

`npm install` must finish without an audit vulnerability. Verify with:

```powershell
npm audit
```

## 7. Environment variables

PAINT-IT has no required environment variable. Copying `.env.example` is optional and must not be used for Reddit credentials.

## 8. Local browser development

```powershell
npm run dev
```

Open the local URL shown by Vite. Reddit context and Redis are unavailable here, so the client deliberately uses deterministic single-session fallbacks. Local creator publication is stored in browser `localStorage` and is clearly labeled; it is not presented as a Reddit post.

## 9. Create the development subreddit and playtest post

Run:

```powershell
npm run dev:reddit
```

The current official Devvit quickstart states that playtest creates an app development subreddit and a test post automatically when needed, then prints the Reddit URL. Open that exact URL and refresh after rebuilds. If app ownership or slug mismatches, fix `devvit.json` before retrying.

## 10. Install in a specific subreddit

Use a subreddit where the logged-in account is a moderator. The Devvit playtest output and Developer Portal provide the supported installation path for the current app version. Do not attempt traditional Reddit OAuth installation.

If the default development community is sufficient, no script change is required. For a named community, use the current `devvit playtest` prompt/options shown by `npx devvit playtest --help`; do not paste an older guessed flag.

## 11. Create an official daily challenge

The repository ships seven validated official configurations in `src/shared/challenges.ts`. The daily selection is deterministic by UTC day.

In the test subreddit:

1. Open the moderator menu.
2. Choose **Create a new post** for today's challenge or **Publish next daily memory** for the next UTC day.
3. The registered `/internal/menu/...` endpoint calls `reddit.submitCustomPost()` and navigates to the created post.
4. Confirm the post opens the `default` inline entry and expands to `game`.

Do not claim success unless Reddit returns a post ID and the post visibly loads.

## 12. Create a community challenge

1. Open Creator Studio.
2. Draw 5–16 closed regions or load the sample sketch.
3. Run region detection and fix any gap/tiny-region message.
4. Color every region.
5. Run serialized validation.
6. Enter a sanitized title and optional prompt.
7. Publish.

In Reddit playtest, `/api/creator/publish` verifies the SHA-256 payload, stores the immutable version, then creates a custom post. In local browser mode it saves the payload only to local storage.

## 13. Run tests

```powershell
npm run type-check
npm run lint
npm test
npm run build
```

Full gate:

```powershell
npm run check
```

Expected current result: 28 tests pass, type-check passes, lint passes, and Vite reports `Build complete`.

## 14. Debug common errors

### App name is invalid or unavailable

Devvit names must be 3–16 characters, lowercase, start with a letter, and contain only letters, numbers, or hyphens. Register another slug and update `devvit.json`.

### Local `/api` requests return HTML or 404

Expected outside Reddit. The local client fallback should activate. Use `npm run dev:reddit` to test server routes and Redis.

### Post looks like plain text

Verify the code calls `reddit.submitCustomPost()`, not a normal text-post API, and that `devvit.json` declares the `default` and `game` entrypoints.

### Creator detects fewer regions

Zoom in on the sketch and close visible gaps. The detector intentionally does not repair large openings. Each region must occupy at least 0.6% of the 480×480 canvas.

### Redis write fails

Keep read-only play available, show the retry message, and inspect Devvit logs for quota/storage errors. Do not delete arbitrary data. The documented installation limit is 500MB and request limit is 5MB; PAINT-IT caps creator payloads at 220KB.

### Build reports a large chunk

Phaser is lazy-loaded only in gameplay/creator routes. Confirm the feed/splash entry remains separate. A Phaser chunk is expected; loading it in the inline preview is not.

### Login or upload fails

Run `npm run login` again and confirm the authenticated account owns the registered slug. Do not edit token files manually.

## 15. Development diagnostics

Use browser performance tools in local mode and Devvit logs in playtest. Check:

- no horizontal overflow at 320, 390, 430, 768, and Reddit desktop widths;
- input remains responsive at a device pixel ratio capped by the browser/Phaser renderer;
- no growing Phaser canvas count after repeated rounds;
- pending submission can be retried once network access returns;
- reduced-motion mode removes pulse/drain/splash delays.

## 16. Upload a production candidate

```powershell
npm run deploy
```

This first runs type-check, lint, tests, and build, then executes `devvit upload`. Stop if any gate fails. Record the uploaded version from CLI output.

## 17. Submit for Reddit review

```powershell
npm run launch
```

This uploads the checked build and runs `devvit publish`, submitting the app through the current review flow. Approval is not automatic. Apps intended for communities over the documented review threshold require approval.

## 18. App listing and public demo

After upload, confirm the listing in the Developer Portal. Replace the placeholder in `SUBMISSION.md` with the exact public app URL.

For the demo:

1. Install the approved/playtest-compatible app in a public subreddit you moderate.
2. Create an official daily post through the moderator menu.
3. Open it while logged out or from a second permitted account and verify the feed preview, expansion, full attempt, and reveal.
4. Copy the public subreddit URL and exact public post URL into `SUBMISSION.md` and Devpost.

## 19. Devpost links

Before submission, replace all placeholders in `SUBMISSION.md`:

- app listing URL;
- public subreddit URL;
- public demo-post URL;
- team Reddit usernames;
- repository URL if included;
- demo video URL if recorded.

The verified deadline is July 15, 2026 at 6:00pm PDT / July 16 at 6:30am IST.

## 20. Production checklist

- `npm run check` passes from a clean checkout.
- `npm audit` reports 0 vulnerabilities.
- Mobile happy path works by touch without explanation.
- Tap and drag do not paint outside a region.
- Two peeks are enforced by server state.
- Duplicate submit returns the same result.
- Two accounts cannot each create multiple collective votes for one challenge version.
- Creator gaps/tiny regions cannot publish.
- Public post contains no fake players, ranks, or social percentages.
- Scheduler and read-triggered reveal produce identical assignments.
- Report/moderation path and storage-quota error are tested in playtest.
- App listing, subreddit, and demo post are public.

## 21. Recovery and rollback

There is no guessed rollback command in this guide. If a candidate is bad:

1. Stop publication and hide the affected demo post through normal Reddit moderation.
2. Restore the last known-good Git commit on a new branch.
3. Run `npm ci` and `npm run check`.
4. Upload the corrected code as a new Devvit app version using `npm run deploy`.
5. Recreate only the affected post. Published challenge versions remain immutable; create a new version rather than mutating stored geometry.

Reveal finalization and daily publication are idempotent, so retrying them does not double-count votes or intentionally duplicate a daily key.

## 22. Final smoke test

Use one moderator and one non-moderator account. Complete one first ranked attempt, retry the same submit, complete a practice attempt, publish a creator challenge, wait for or trigger reveal finalization, and verify only one first attempt affects totals. Capture mobile and desktop screenshots for Devpost and `design-qa.md`.

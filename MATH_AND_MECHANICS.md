# Mathematics and mechanics

## Formula version

All ranked results store `score-v1`. Published challenges also store the formula version so future changes cannot silently rescore old attempts.

## Region weights

For region `i`, area `a_i`, total colorable area `A`, and `n` regions:

```text
w_i = 0.65(a_i/A) + 0.35(1/n)
```

The sum is exactly 1 because both component distributions sum to 1. This keeps a large whale more important than a tiny window without allowing either pure pixel area or pure equal-region weighting to dominate.

`a_i` is not a polygon estimate. It is the exact number of pixels owned by region `i` in the serialized 480×480 ownership map. The maps reject overlap and out-of-range indexes, so every colorable pixel contributes to exactly one region and `A = Σ a_i`.

Example with areas 60 and 40:

```text
w_1 = 0.65(0.60) + 0.35(0.50) = 0.565
w_2 = 0.65(0.40) + 0.35(0.50) = 0.435
```

## Accuracy

```text
accuracy = Σ w_i × I(player_i = target_i)
```

`I` is 1 only when discrete palette indexes match exactly. RGB similarity is never used. Palette validation prevents near-identical choices.

## Time multiplier

Only repaint time is scored. The server subtracts the challenge's fixed reference duration and the documented 760ms drain from its own attempt interval.

```text
time = 0.70 + 0.30 × max(0, 1 - elapsed_seconds/60)
```

Boundaries:

- 0s → 1.00
- 30s → 0.85
- 60s or longer → 0.70

The floor prevents a fast inaccurate guess from dominating and avoids making accessibility needs catastrophic.

## Peek multiplier

- 0 peeks → 1.00
- 1 peek → 0.85
- 2 peeks → 0.70

Each peek lasts one second; repaint time continues. The server records peek count, so changing the client label cannot change the score.

## Final score

```text
base = round(1000 × accuracy^1.6 × time × peek)
bonus = 100 only when accuracy = 1 and peeks = 0
final = clamp(base + bonus, 0, 1100)
```

Worked perfect example at 30 seconds and no peeks:

```text
base = round(1000 × 1^1.6 × 0.85 × 1) = 850
bonus = 100
final = 950
```

The same attempt with one peek scores `round(850 × 0.85) = 723` and receives no perfect bonus.

## Attempt rules

- Server issues attempt ID and timestamp.
- Ranked, practice, and creator-test attempts are separated.
- Every scored region must have a palette index.
- Maximum two peeks.
- Only an authenticated user's first valid ranked completion for a challenge version reaches the leaderboard and collective votes.
- Idempotency keys return the original result for a retried submit.
- Practice attempts never alter collective state.

## Collective memory

For region `r` and palette index `k`:

```text
V[r,k] = unique first attempts assigning k to r
M[r] = argmax_k V[r,k]
C[r] = max_k V[r,k] / Σ_k V[r,k]
R[r] = V[r,target[r]] / Σ_k V[r,k]
```

Collective weighted accuracy applies the same `w_i` distribution to `M[r]` versus the original target.

## Tie policy

1. Mark the region tied in reveal data.
2. Among tied colors, choose the color with the larger total vote count across the challenge.
3. If still tied, choose using an FNV-1a hash of `challengeIntegrityHash:regionIndex`.
4. Never favor the original target.

## Reveal insights

- Most forgotten: minimum `R[r]` among regions with votes.
- Strongest remembered: maximum `R[r]`.
- Most confused pair: highest summed incorrect `target → chosen` count; deterministic lexical tie break.
- Perfect recall rate: perfect first attempts / first-attempt sample.
- Consensus: mean region confidence.
- Small samples display their actual count; zero samples display no statistics.

## Geometry and hit testing

Creator strokes are simplified, endpoints snap only within 10 logical pixels, and the 480×480 raster detector:

1. marks outline pixels;
2. flood-fills from canvas edges to label outside;
3. finds remaining 4-connected components;
4. rejects components under 0.6% of the canvas;
5. requires 5–16 valid regions;
6. traces boundary edges into a stable contour.

The detected component pixels are run-length encoded into one ownership map. Region metadata is recomputed from that map, including exact owned area and an actually owned interior touch point. Gameplay transforms pointer coordinates into logical space and reads the owner at that pixel. A point on an outline may resolve to a nearby owned pixel only within 8 logical pixels; larger distances are rejected. The same map drives the displayed fill and the completed-region counter, so acquisition, painting, completion, and score area cannot disagree.

## Physics policy

Phaser input determines the touched logical point; the deterministic ownership map determines the region. Phaser alpha tweens and camera feedback are cosmetic only. Physics or animation never decides a color, score, vote, completion, or fill.

## Anti-cheat limitations

PAINT-IT prevents client-selected scores, malformed assignments, extra peeks, duplicate collective votes, version mutation, and accidental double-submit. It cannot prevent screenshots, a second device, browser automation, or a player memorizing via external help. This is a casual social memory game, not a security-proof tournament.

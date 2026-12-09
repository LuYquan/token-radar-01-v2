[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/LuYquan/token-radar-01-v2/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/LuYquan/token-radar-01-v2/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Radar — radar-3

198 protocols with no token yet, ranked by **expected value**: what a token
would be worth if it launches, times the chance it launches. Built from the
sealed snapshot only (758 protocols, 2026-11-14). Nothing here names a
protocol the model was told to like.

## The model

**Launch value** — a fitted size curve, not a hardcoded list. `log10(market
cap) = 3.02 + 0.52 × log10(TVL)`, fitted on the 128 live-token peers that
price a token today. Terms are added in order (size, category, growth, age,
chains, two placebos) and kept only if they lower the miss in **both**
leave-one-out and a walk-forward test (fit on listed before 2025-06-01,
test on listed after). Only the size curve survived both. Median miss
×3.40 leave-one-out (flat median ×5.09); walk-forward RMSE 1.09 (flat 1.26).

**Token odds** — a logistic regression on the peers' own record: 1 if the
protocol records a token today, 0 if not. Features: age, size, category
token share (shrunk), 7-day TVL change, chain count. A group is kept only
if it improves the 5-fold out-of-fold Brier and AUC **and** the walk-forward
AUC on later listings. All five real terms kept; the placebo rejected.
Out-of-fold AUC 0.74, Brier 0.206 vs base 0.248; walk-forward AUC 0.69.
The record behind the odds: 0–1y 32.5%, 1–2y 38.3%, 2–3y 54.7%, 3+y 79.1%.

**Implied value** = launch value × token odds. **Rank ranges** come from
200 bootstrap resamples of the 128 launch peers, refitting the size curve
each time. **Farm verdicts** are costed: slice = (ticket ÷ TVL) × drop share
× implied value, minus gas (3 + horizon weeks of transactions at the
cheapest chain's fee); net/hour ≥ $25 is FARM. Default ticket $5,000,
drop share 7.5%, horizon 12 weeks — the dashboard lets you change all three.

## Results (default farm settings)

198 rows (40 watchlist + 158 early), 35 FARM / 119 MARGINAL / 44 SKIP.
Total implied value $907.5M, median $2.9M. Top: Veda $33.0M, USDD $32.3M,
Bittensor dTAO $21.1M. The full ledger accounts for all 758 protocols:
198 ranked, 144 set aside (below the $50M floor, too young, or dead),
416 live-token (they price the model instead of being ranked).

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Reads the snapshot, writes `board.json`, `data.js`, `dashboard/`,
`screenshots/` and `dossier.json` to the output directory. Deterministic:
two runs write byte-identical outputs. The dashboard (`dashboard/`) reads
only `data.js` — zero network requests — and recomputes every row's
implied value, the watchlist coverage, the ledger total and the checksum
in the browser; the footer shows PASS/FAIL.

## Files

- `lib/model.ts` — the whole model: snapshot parsing, launch-value ladder,
  token-odds logistic, bootstrap ranges, farm economics, ledger, checksum.
- `main.ts` — entrypoint: reads the snapshot, writes the board, the
  dashboard data, copies `dashboard/` and `screenshots/`, builds the dossier.
- `dashboard/` — the page: KPI strip, integrity strip, protocol accounting,
  three evidence panels, sortable/filterable board with a detail drawer,
  full ledger, live-token comparables, model & validation.
- `screenshots/` — board, detail view, filtered view (the first is the cover).
- `vendor/makefun-board.ts` — the kit's dossier builder, unchanged.

## Notes

- `change_7d` in the snapshot is in **percent** units (-8.22 means -8.22%);
  609 of 754 non-null values are below -1, which is impossible for a
  fraction. The model clamps it to [-50, 100] then divides by 100; the
  dashboard prints the percent as-is.
- The walk-forward odds test is AUC, not Brier: the late set's base rate is
  0.336 against the early set's 0.611, so a model fit on the early set is
  miscalibrated on the late set by construction and its Brier is worse than
  the late base rate no matter how well it ranks.

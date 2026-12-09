# LaunchScope Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/kishag212/launchscope-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/kishag212/launchscope-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

LaunchScope turns make.fun’s sealed DefiLlama snapshot into a tested pre-token opportunity board. It fits valuation relationships on 119 live-token peers, fits launch odds separately across 604 eligible protocols, validates both models out of sample, and gives 198 protocols a pro-rata, fee-and-carry-aware farming verdict.

The full selection rules, model assumptions, risk flags, and planning logic are documented in [METHODOLOGY.md](METHODOLOGY.md).

## What makes the radar useful

- Accounts for all 758 snapshot protocols and covers all 40 required watchlist protocols.
- Keeps live-token protocols out of the pre-token ranking.
- Learns an auditable ridge-regression valuation from live-token TVL, age, growth, and broad category peers.
- Reports deterministic five-fold and time-ordered holdouts against a flat TVL-multiple baseline.
- Estimates launch probability with a separate regularized logistic model using nonlinear TVL and age terms, momentum, category, and chain signals.
- Reports five-fold odds calibration and a chronological blind test (0.790 forward AUC; 0.069 Brier score).
- Prices each farm plan from a disclosed pro-rata community-pool assumption, net of network fees, activity time, and 4.25% annual opportunity-cost carry.
- Offers high-conviction, momentum, and lean-capital shortlists.
- Works entirely offline with no framework, package dependency, or network request.

## Run it

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/token-radar-01-kit/input/snapshot.json
python3 -m http.server 4173 --directory out
```

Then open `http://localhost:4173/dashboard/`.

## Model

The fitted valuation applies the same published coefficients to every protocol:

```text
log(implied value) = β0 + β1 log(TVL) + β2 log(age + 30) + β3 growth + category
```

Ridge regularization stabilizes the small broad-category effects. On the sealed snapshot, median five-fold error is 3.46× versus 5.99× for a flat TVL multiple; the time-ordered holdout is 4.23× versus 4.87×. These are comparative research estimates, not price forecasts.

## Safety

LaunchScope is a research interface, not financial advice. Implied values are model outputs, token issuance is never assumed, and each farm plan limits capital exposure and defines an exit condition.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>

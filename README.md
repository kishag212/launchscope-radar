# LaunchScope Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/kishag212/launchscope-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/kishag212/launchscope-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

LaunchScope turns make.fun’s sealed DefiLlama snapshot into a transparent pre-token opportunity board. It ranks protocols by modeled implied value, scores the completeness of the evidence separately, and gives every protocol a budgeted farming plan with explicit time, cost, risk, and exit rules.

The full selection rules, model assumptions, risk flags, and planning logic are documented in [METHODOLOGY.md](METHODOLOGY.md).

## What makes the radar useful

- Covers all 40 required watchlist protocols and adds early protocols below the TVL floor.
- Keeps live-token protocols out of the pre-token ranking.
- Uses one auditable valuation function based on TVL, category, seven-day growth, operating age, and staleness.
- Separates modeled value from evidence confidence.
- Adds a launch signal and explicit uncertainty range without pretending to predict issuance.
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

The valuation function applies the same rules to every protocol:

```text
implied value = TVL × 0.22 × category × growth × maturity × staleness
```

Growth is capped to limit one-week outliers. Category rules are broad and name-independent. Maturity and staleness use the recorded listing age with a documented fallback when age is unavailable. Confidence and launch signal are separate from the value ranking.

## Safety

LaunchScope is a research interface, not financial advice. Implied values are model outputs, token issuance is never assumed, and each farm plan limits capital exposure and defines an exit condition.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>

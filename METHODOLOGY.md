# LaunchScope methodology

## Purpose

LaunchScope is a pre-token research instrument, not a price oracle.
It ranks protocols that have no recorded token in the supplied snapshot.
It uses only the sealed competition data and performs no network requests.
Every displayed estimate can be recomputed from fields shown in the detail drawer.
The model is intentionally simple enough to audit without specialized software.
The ranking answers a narrow question: which observed protocols merit deeper launch research?
It does not answer whether a token will launch or whether participation will be profitable.

## Input boundary

The build accepts the official `snapshot.json` file or its containing directory.
The snapshot date is treated as the only valid observation date.
Protocol TVL is taken from `tvl_usd` without interpolation.
Seven-day change is taken from `change_7d` when present.
Protocol age is measured from `listed_at` to the snapshot date.
Chains and categories are copied as descriptive evidence.
Market-cap, symbol, and CoinGecko fields determine recorded token status.
No browser cache, API response, or current market value enters the model.
This boundary makes two runs over the same snapshot byte-for-byte reproducible.

## Candidate selection

Every slug in the official watchlist is retained.
The watchlist is a coverage floor rather than a ranking ceiling.
Additional candidates must have no market cap, CoinGecko identifier, or symbol.
Centralized exchanges are excluded from the extra-candidate pool.
Version-suffixed deployments are excluded to avoid double-counting protocol families.
Eligible below-floor candidates are ordered by TVL before the early set is capped.
The default early set adds 160 protocols beyond the required watchlist.
The resulting board contains 200 pre-token rows for this snapshot.
Live-token protocols are held in a separate comparison set.
Live-token market values never enter the pre-token ranking.

## Implied-value model

The model begins with 22 percent of observed TVL.
This base is a comparative scale, not a forecasted fully diluted valuation.
An auditable category factor ranges from 0.82 to 1.12.
The factor reflects broad capital-efficiency patterns such as lending, allocation, exchange, or bridge activity.
Protocol names never affect this factor.
Seven-day change is clamped between negative 60 and positive 120 percent.
The clamped change is multiplied by a growth weight of 0.35.
The resulting growth multiplier is one plus the weighted percentage change.
Missing seven-day change receives a neutral growth multiplier.
Maturity begins at 0.72 for a newly listed protocol.
Maturity increases linearly across the first 730 observed days.
The maturity adjustment reaches 1.0 after two years.
Unknown listing age is modeled as 365 days.
Protocols observed for more than 1,095 days receive a 0.85 staleness multiplier.
Implied value equals TVL times the base, category, growth, maturity, and staleness multipliers.
The final value is rounded to the nearest dollar and floored at one dollar.
The interface displays an uncertainty range from 65 to 145 percent of the point estimate.
Every protocol is scored by the same function.
Protocol names never trigger special multipliers or exceptions.
Ties are broken deterministically by slug.

## Launch signal

Launch signal is a zero-to-100 prioritization score separate from modeled value.
It combines evidence confidence, bounded momentum, operating age, and required-watchlist status.
The score helps distinguish a large theoretical value from an opportunity with measurable evidence.
It does not predict that a token will launch.
The board exposes the launch signal and confidence together to prevent false precision.

## Confidence

Confidence describes evidence completeness, not upside.
It does not change the implied-value ordering.
The score starts from a common baseline for every included protocol.
Recorded seven-day change adds evidence confidence.
Recorded listing age adds evidence confidence.
At least one chain adds evidence confidence.
TVL at or above the official floor adds evidence confidence.
Operating history adds confidence in graduated age bands.
Extremely large weekly change receives a transient-growth penalty.
Short operating history receives an explicit risk flag.
Missing listing age receives an explicit risk flag.
Missing weekly change receives an explicit risk flag.
Scores are capped to the zero-to-100 interval.
Labels translate the numeric score into high, medium, or speculative evidence quality.

## Momentum

Momentum is shown separately from implied value and confidence.
Positive weekly change contributes a bounded momentum component.
Negative weekly change reduces that component.
Higher TVL adds a modest scale component.
Longer observed history adds a modest durability component.
The fast-movers preset requires at least 10 percent seven-day growth.
Large momentum does not erase a transient-growth warning.
Users can therefore distinguish speed from evidence quality.

## Risk flags

Risk flags are deterministic observations derived from snapshot fields.
TVL contraction is flagged when seven-day change is at or below negative 10 percent.
Transient growth is flagged when absolute seven-day change exceeds 50 percent.
Below-floor scale is flagged when TVL is less than the watchlist floor.
Unknown age is flagged when no valid listing date is recorded.
Short history is flagged for protocols younger than 180 days.
Long-running pre-token status is flagged after three years.
High network fees are flagged when Ethereum is the first listed chain.
The first flag is surfaced in the board for rapid scanning.
The full set is displayed in the protocol detail drawer.
A lack of flags means only that these snapshot checks found none.
It does not certify a protocol as safe.

## Farming-plan construction

Farming plans are educational research runbooks, not transaction instructions.
Capital tiers are based on TVL bands and capped at 500 dollars.
The lowest tier uses 75 dollars of working capital.
The model assigns a small weekly network-cost estimate by chain.
Ethereum receives the largest default weekly network-cost estimate.
Lower-cost chains receive a smaller default estimate.
Unknown chains use a conservative middle estimate.
Hold periods are based on recorded operating age.
Younger protocols receive longer observation periods.
Older protocols receive shorter default observation periods.
Unknown age receives a 45-day default period.
Each plan begins with a dedicated wallet and verified official address.
Each plan states the maximum funded exposure before the first interaction.
The primary action is selected from the protocol category.
Lending protocols receive a supply-and-repay research loop.
Exchange protocols receive a small two-asset liquidity loop.
Bridge protocols receive a round-trip transfer loop.
Staking protocols receive a stake-and-retain loop.
Other categories receive a vault-deposit research loop.
Every plan limits exposure to the stated capital budget.
Every plan includes an eight-percent loss exit threshold.
Every plan exits on paused withdrawals or a reported incident.
Every plan calls for one category-relevant weekly interaction.
Every plan requires a transaction and balance log.
Every plan ends with an official rewards-page review.
Every plan warns against unsolicited claim fees.
Costs and time are printed beside every step.

## Dashboard behavior

The dashboard is a static HTML, CSS, and JavaScript application.
Its data is injected by the local build as `data.js`.
It remains usable with networking disabled.
Search matches protocol name, category, and chain.
Category filtering uses snapshot categories verbatim.
Token-status tabs keep modeled and live values visually separate.
Quick presets expose full, high-conviction, fast-mover, and lean-farm views.
Sortable columns support rank, name, TVL, weekly change, launch signal, and implied value.
Risk filtering separates measured, elevated, and high-risk snapshot profiles.
Selecting a row opens its evidence and plan without navigating away.
URL hashes preserve a selected protocol or category for repeatable screenshots.
The page recomputes each selected implied value as an integrity check.
The displayed model equation matches the implementation constants.
Reduced-motion preferences disable decorative transitions.
Keyboard focus styles remain visible throughout the interface.

## Reproducibility

The entry uses the Node standard library only.
No package installation is required.
The build validates watchlist coverage before writing artifacts.
It refuses an invalid board rather than shipping partial output.
It checks the exact dashboard-file count.
It checks the allowed screenshot count.
It checks screenshot names and individual byte caps.
It writes the dossier only after all other artifacts are complete.
The official make.fun helper then rebuilds the dossier from those artifacts.
This order ensures that the dossier describes the exact submitted output.

## Interpretation limits

TVL can move quickly and may include mercenary capital.
Weekly growth can be temporary, manipulated, or caused by accounting changes.
Listing age measures index history rather than protocol development history.
Token absence in the snapshot does not prove that no token exists elsewhere.
Category labels can be broad and do not replace protocol-specific diligence.
Network-cost estimates are planning placeholders rather than live quotes.
Farming participation can expose users to smart-contract and bridge risk.
Points programs can change rules or provide no token allocation.
Implied value should be used for relative research prioritization only.
Users should verify contracts, documentation, audits, and withdrawal paths independently.
No row is a recommendation to buy, sell, deposit, bridge, or stake assets.

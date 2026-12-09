// The token radar's model: one snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and may add
// pre-token protocols beyond the required watchlist: the discovery rows the radar exists to find. A protocol is
// pre-token when its index entry records no token (no market cap, no CoinGecko id, no symbol); the
// snapshot's live-token protocols are kept apart and shown as the market's own values, never mixed into
// the ranked board.
//
// Implied value follows only from the snapshot's live-token peers:
//
//   log(value) = intercept + b1 log(TVL) + b2 log(age+30) + b3 growth + category
//
// Ridge regression fits the value/TVL relationship; a separate nonlinear logistic model fits launch
// odds. Five-fold and time-ordered holdouts test both, no protocol name is ever a feature, and
// fee-plus-carry economics stay separate.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them and the sandbox may change them. */
export interface ModelConstants {
  growth_floor: number;
  growth_cap: number;
  unknown_age_days: number;
  ridge_lambda: number;
  carry_rate: number;
}

export const MODEL: ModelConstants = {
  growth_floor: -60,
  growth_cap: 120,
  unknown_age_days: 365,
  ridge_lambda: 5,
  carry_rate: 0.0425,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'launchscope-6 evidence-economics';

const PEER_GROUPS = ['credit', 'yield', 'exchange', 'staking', 'infra', 'trading'] as const;
type PeerGroup = typeof PEER_GROUPS[number] | 'other';

export interface FittedModel {
  coefficients: number[];
  feature_names: string[];
  anchor_count: number;
}

export interface ValidationSummary {
  anchor_count: number;
  five_fold_error_x: number;
  five_fold_baseline_x: number;
  walk_forward_error_x: number;
  walk_forward_baseline_x: number;
  odds_sample_count: number;
  odds_live_count: number;
  odds_brier: number;
  odds_baseline_brier: number;
  odds_auc: number;
  odds_walk_forward_brier: number;
  odds_walk_forward_auc: number;
}

export interface FittedOddsModel {
  coefficients: number[];
  feature_names: string[];
  categories: string[];
  sample_count: number;
  live_count: number;
}

export interface UniverseSummary {
  total: number;
  ranked_pre_token: number;
  live_token_anchors: number;
  set_aside: number;
  other_pre_token: number;
}

/** How many rankable pre-token protocols beyond the required watchlist the radar carries, by TVL. */
export const EARLY_ROWS = 158;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    intercept: number;
    tvl_linear: number;
    age_coefficient: number;
    growth_coefficient: number;
    category_adjustment: number;
    growth_pct: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  peer_group: string;
  launch_probability: number;
  expected_launch_value_usd: number;
  carry_cost_usd: number;
  total_drag_usd: number;
  break_even_share_ppm: number;
  expected_reward_usd: number;
  net_reward_usd: number;
  activity_hours: number;
  net_value_per_hour_usd: number;
  farm_verdict: 'FARM' | 'THIN' | 'SKIP';
  confidence_score: number;
  confidence_label: 'high' | 'medium' | 'speculative';
  momentum_score: number;
  launch_score: number;
  risk_level: 'measured' | 'elevated' | 'high';
  value_low_usd: number;
  value_high_usd: number;
  in_watchlist: boolean;
  capital_usd: number;
  hold_days: number;
  weekly_cost_usd: number;
  total_fee_budget_usd: number;
  risk_flags: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  fitted_model: FittedModel;
  fitted_odds: FittedOddsModel;
  validation: ValidationSummary;
  universe: UniverseSummary;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Broad groups keep sparse categories estimable without ever keying on a protocol name. */
export function peerGroup(category: string | null): PeerGroup {
  const value = (category ?? '').toLowerCase();
  if (/(rwa|stable|cdp|lend|collateral)/.test(value)) return 'credit';
  if (/(curator|allocator|yield|farm)/.test(value)) return 'yield';
  if (/(dex|exchange|liquidity)/.test(value)) return 'exchange';
  if (/stak/.test(value)) return 'staking';
  if (/(bridge|chain|infra)/.test(value)) return 'infra';
  if (/(derivative|perpetual|prediction|option)/.test(value)) return 'trading';
  return 'other';
}

function features(protocol: SnapshotProtocol, asOf: string, model: ModelConstants): number[] {
  const age = ageDays(asOf, protocol.listed_at);
  const growth = Math.min(model.growth_cap, Math.max(model.growth_floor, finite(protocol.change_7d, 0))) / 100;
  const group = peerGroup(protocol.category);
  return [
    1,
    Math.log(Math.max(1, protocol.tvl_usd)),
    Math.log((age ?? model.unknown_age_days) + 30),
    growth,
    ...PEER_GROUPS.map((name) => group === name ? 1 : 0),
  ];
}

function solve(matrix: number[][], vector: number[]): number[] {
  const a = matrix.map((row) => row.slice());
  const b = vector.slice();
  for (let col = 0; col < a.length; col++) {
    let pivot = col;
    for (let row = col + 1; row < a.length; row++) if (Math.abs(a[row]![col]!) > Math.abs(a[pivot]![col]!)) pivot = row;
    [a[col], a[pivot]] = [a[pivot]!, a[col]!];
    [b[col], b[pivot]] = [b[pivot]!, b[col]!];
    const divisor = a[col]![col]!;
    for (let j = col; j < a.length; j++) a[col]![j] /= divisor;
    b[col] /= divisor;
    for (let row = 0; row < a.length; row++) {
      if (row === col) continue;
      const factor = a[row]![col]!;
      for (let j = col; j < a.length; j++) a[row]![j] -= factor * a[col]![j]!;
      b[row] -= factor * b[col]!;
    }
  }
  return b;
}

function liveAnchors(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter((p) => (p.mcap_usd ?? 0) > 0 && p.tvl_usd > 0 && p.category !== 'CEX');
}

export function fitPeerModel(snapshot: Snapshot, rows: SnapshotProtocol[] = liveAnchors(snapshot), model: ModelConstants = MODEL): FittedModel {
  const width = 4 + PEER_GROUPS.length;
  const gram = Array.from({ length: width }, () => Array<number>(width).fill(0));
  const target = Array<number>(width).fill(0);
  for (const protocol of rows) {
    const x = features(protocol, snapshot.as_of, model);
    const y = Math.log(protocol.mcap_usd!);
    for (let i = 0; i < width; i++) {
      target[i] += x[i]! * y;
      for (let j = 0; j < width; j++) gram[i]![j] += x[i]! * x[j]!;
    }
  }
  for (let i = 1; i < width; i++) gram[i]![i] += model.ridge_lambda;
  return {
    coefficients: solve(gram, target).map(round4),
    feature_names: ['intercept', 'log_tvl', 'log_age_plus_30', 'growth_7d', ...PEER_GROUPS],
    anchor_count: rows.length,
  };
}

function predictValue(protocol: SnapshotProtocol, snapshot: Snapshot, fitted: FittedModel, model: ModelConstants): number {
  const logValue = features(protocol, snapshot.as_of, model).reduce((sum, x, i) => sum + x * fitted.coefficients[i]!, 0);
  return Math.max(1, Math.round(Math.exp(Math.min(30, logValue))));
}

function median(values: number[]): number {
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

function factorError(rows: SnapshotProtocol[], snapshot: Snapshot, fitted: FittedModel, model: ModelConstants): number {
  return median(rows.map((p) => Math.exp(Math.abs(Math.log(predictValue(p, snapshot, fitted, model) / p.mcap_usd!)))));
}

function baselineError(train: SnapshotProtocol[], test: SnapshotProtocol[]): number {
  const multiple = median(train.map((p) => p.mcap_usd! / p.tvl_usd));
  return median(test.map((p) => Math.exp(Math.abs(Math.log((p.tvl_usd * multiple) / p.mcap_usd!)))));
}

export function validatePeerModel(snapshot: Snapshot, model: ModelConstants = MODEL): ValidationSummary {
  const anchors = liveAnchors(snapshot);
  const folds: number[] = [];
  const baselines: number[] = [];
  for (let fold = 0; fold < 5; fold++) {
    const test = anchors.filter((_, i) => i % 5 === fold);
    const train = anchors.filter((_, i) => i % 5 !== fold);
    folds.push(factorError(test, snapshot, fitPeerModel(snapshot, train, model), model));
    baselines.push(baselineError(train, test));
  }
  const ordered = anchors.slice().sort((a, b) => Date.parse(a.listed_at ?? '1970-01-01') - Date.parse(b.listed_at ?? '1970-01-01'));
  const cut = Math.floor(ordered.length * 0.8);
  const train = ordered.slice(0, cut);
  const test = ordered.slice(cut);
  const odds = validateOddsModel(snapshot, model);
  return {
    anchor_count: anchors.length,
    five_fold_error_x: round2(median(folds)),
    five_fold_baseline_x: round2(median(baselines)),
    walk_forward_error_x: round2(factorError(test, snapshot, fitPeerModel(snapshot, train, model), model)),
    walk_forward_baseline_x: round2(baselineError(train, test)),
    ...odds,
  };
}

function oddsRows(snapshot: Snapshot): SnapshotProtocol[] {
  const oddsStructural = /(bridge|cross chain|liquid staking|restaking|wrapped|reserve currency)/i;
  return snapshot.protocols.filter((p) => p.category !== 'CEX' && p.tvl_usd > 0 && (!isPreToken(p) || (!VERSIONED.test(p.name) && !oddsStructural.test(p.category ?? ''))));
}

const ODDS_CHAINS = ['ethereum', 'solana', 'base', 'arbitrum', 'bitcoin', 'bsc', 'polygon', 'avalanche', 'cosmos'] as const;

function oddsCategories(snapshot: Snapshot): string[] {
  const counts = new Map<string, number>();
  for (const p of oddsRows(snapshot)) {
    const category = (p.category ?? 'Other').toLowerCase();
    counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  return [...counts.entries()].filter(([, count]) => count >= 4).map(([category]) => category).sort();
}

function oddsFeatures(protocol: SnapshotProtocol, snapshot: Snapshot, model: ModelConstants, categories: string[]): number[] {
  const age = ageDays(snapshot.as_of, protocol.listed_at) ?? model.unknown_age_days;
  const growth = Math.min(model.growth_cap, Math.max(model.growth_floor, finite(protocol.change_7d, 0))) / 100;
  const category = (protocol.category ?? 'Other').toLowerCase();
  const chains = protocol.chains.map((chain) => chain.toLowerCase());
  const logTvl = (Math.log(Math.max(1, protocol.tvl_usd)) - Math.log(50_000_000)) / 4;
  const logAge = (Math.log(age + 30) - Math.log(395)) / 3;
  const chainCount = Math.min(5, protocol.chains.length) / 5;
  return [
    1,
    logTvl,
    logTvl * logTvl,
    logAge,
    logAge * logAge,
    logTvl * logAge,
    growth,
    Math.max(0, growth),
    Math.max(0, -growth),
    chainCount,
    chainCount * chainCount,
    protocol.change_7d === null ? 1 : 0,
    protocol.listed_at === null ? 1 : 0,
    ...PEER_GROUPS.map((name) => peerGroup(protocol.category) === name ? 1 : 0),
    ...categories.map((name) => category === name ? 1 : 0),
    ...ODDS_CHAINS.map((name) => chains.some((chain) => chain.includes(name)) ? 1 : 0),
  ];
}

const sigmoid = (n: number): number => 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, n))));

function fitOddsModel(snapshot: Snapshot, rows: SnapshotProtocol[] = oddsRows(snapshot), model: ModelConstants = MODEL): FittedOddsModel {
  const categories = oddsCategories(snapshot);
  const featureNames = ['intercept', 'log_tvl', 'log_tvl_sq', 'log_age', 'log_age_sq', 'tvl_age', 'growth_7d', 'growth_positive', 'growth_negative', 'chain_count', 'chain_count_sq', 'growth_missing', 'age_missing', ...PEER_GROUPS.map((name) => `peer:${name}`), ...categories.map((name) => `category:${name}`), ...ODDS_CHAINS.map((name) => `chain:${name}`)];
  const width = featureNames.length;
  const coefficients = Array<number>(width).fill(0);
  const rate = 0.32;
  const regularization = 0.6;
  for (let step = 0; step < 1_600; step++) {
    const gradient = Array<number>(width).fill(0);
    for (const protocol of rows) {
      const x = oddsFeatures(protocol, snapshot, model, categories);
      const y = (protocol.mcap_usd ?? 0) > 0 ? 1 : 0;
      const prediction = sigmoid(x.reduce((sum, value, i) => sum + value * coefficients[i]!, 0));
      for (let i = 0; i < width; i++) gradient[i] += (prediction - y) * x[i]!;
    }
    for (let i = 0; i < width; i++) {
      const isExactCategory = featureNames[i]!.startsWith('category:');
      const penalty = i === 0 ? 0 : (isExactCategory ? regularization * 1.75 : regularization) * coefficients[i]!;
      coefficients[i] -= rate * (gradient[i]! / Math.max(1, rows.length) + penalty / Math.max(1, rows.length));
    }
  }
  return {
    coefficients: coefficients.map(round4),
    feature_names: featureNames,
    categories,
    sample_count: rows.length,
    live_count: rows.filter((p) => (p.mcap_usd ?? 0) > 0).length,
  };
}

function predictOdds(protocol: SnapshotProtocol, snapshot: Snapshot, fitted: FittedOddsModel, model: ModelConstants): number {
  const x = oddsFeatures(protocol, snapshot, model, fitted.categories);
  return Math.min(0.95, Math.max(0.02, sigmoid(x.reduce((sum, value, i) => sum + value * fitted.coefficients[i]!, 0))));
}

function brier(labels: number[], predictions: number[]): number {
  return labels.reduce((sum, label, i) => sum + (predictions[i]! - label) ** 2, 0) / Math.max(1, labels.length);
}

function auc(labels: number[], predictions: number[]): number {
  let wins = 0;
  let pairs = 0;
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] !== 1) continue;
    for (let j = 0; j < labels.length; j++) {
      if (labels[j] !== 0) continue;
      pairs++;
      wins += predictions[i]! > predictions[j]! ? 1 : predictions[i] === predictions[j] ? 0.5 : 0;
    }
  }
  return pairs === 0 ? 0.5 : wins / pairs;
}

function validateOddsModel(snapshot: Snapshot, model: ModelConstants): Pick<ValidationSummary, 'odds_sample_count' | 'odds_live_count' | 'odds_brier' | 'odds_baseline_brier' | 'odds_auc' | 'odds_walk_forward_brier' | 'odds_walk_forward_auc'> {
  const rows = oddsRows(snapshot).slice().sort((a, b) => a.slug.localeCompare(b.slug));
  const labels = rows.map((p) => (p.mcap_usd ?? 0) > 0 ? 1 : 0);
  const predictions = Array<number>(rows.length).fill(0);
  const baselines = Array<number>(rows.length).fill(0);
  for (let fold = 0; fold < 5; fold++) {
    const train = rows.filter((_, i) => i % 5 !== fold);
    const fitted = fitOddsModel(snapshot, train, model);
    const prior = train.filter((p) => (p.mcap_usd ?? 0) > 0).length / Math.max(1, train.length);
    rows.forEach((p, i) => {
      if (i % 5 === fold) {
        predictions[i] = predictOdds(p, snapshot, fitted, model);
        baselines[i] = prior;
      }
    });
  }
  const ordered = rows.slice().sort((a, b) => Date.parse(a.listed_at ?? '1970-01-01') - Date.parse(b.listed_at ?? '1970-01-01'));
  const cut = Math.max(1, Math.floor(ordered.length * 0.8));
  const train = ordered.slice(0, cut);
  const test = ordered.slice(cut);
  const forwardModel = fitOddsModel(snapshot, train, model);
  const forwardLabels = test.map((p) => (p.mcap_usd ?? 0) > 0 ? 1 : 0);
  const forwardPredictions = test.map((p) => predictOdds(p, snapshot, forwardModel, model));
  return {
    odds_sample_count: rows.length,
    odds_live_count: labels.reduce((sum, label) => sum + label, 0),
    odds_brier: round4(brier(labels, predictions)),
    odds_baseline_brier: round4(brier(labels, baselines)),
    odds_auc: round4(auc(labels, predictions)),
    odds_walk_forward_brier: round4(brier(forwardLabels, forwardPredictions)),
    odds_walk_forward_auc: round4(auc(forwardLabels, forwardPredictions)),
  };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const STRUCTURAL_SET_ASIDE = /(bridge|cross chain|liquid staking|liquid restaking|restaking|restaked btc|wrapped|wrapper|reserve currency)/i;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name) && !STRUCTURAL_SET_ASIDE.test(p.category ?? '');
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The headline sentence's figures: how many watchlist slugs, how many rows, how many live protocols. */
export interface BoardSummary {
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const fitted = fitPeerModel(snapshot, liveAnchors(snapshot), model);
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but the
  // board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // Discovery rows: rankable pre-token protocols beyond the required watchlist, ordered by TVL and
  // capped. Never a replacement for a watchlist row: a chosen protocol stays chosen.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const x = features(p, snapshot.as_of, model);
    const age = ageDays(snapshot.as_of, p.listed_at);
    const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, finite(p.change_7d, 0)));
    return { p, implied: predictValue(p, snapshot, fitted, model), growthPct, age, x };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      intercept: fitted.coefficients[0]!,
      tvl_linear: fitted.coefficients[1]!,
      age_coefficient: fitted.coefficients[2]!,
      growth_coefficient: fitted.coefficients[3]!,
      category_adjustment: s.x.slice(4).reduce((sum, value, i) => sum + value * fitted.coefficients[i + 4]!, 0),
      growth_pct: s.growthPct,
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const round2 = (n: number): number => Math.round(n * 100) / 100;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 500;
  if (p.tvl_usd >= 1_000_000_000) return 250;
  if (p.tvl_usd >= 100_000_000) return 150;
  return 75;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 28;
}

/** A conservative round-trip gas allowance from the protocol's first recorded chain. */
function weeklyCostFor(p: SnapshotProtocol): number {
  const chain = chainOf(p).toLowerCase();
  if (chain.includes('ethereum')) return 25;
  if (chain.includes('solana')) return 1;
  if (['base', 'arbitrum', 'optimism', 'polygon', 'avalanche', 'bsc'].some((x) => chain.includes(x))) return 3;
  return 6;
}

/** Data confidence is separate from value: it rewards complete, seasoned snapshot evidence. */
function confidenceFor(p: SnapshotProtocol, age: number | null): number {
  let score = 40;
  if (p.change_7d !== null) score += 15;
  if (age !== null) score += 15;
  if (p.chains.length > 0) score += 10;
  if (p.tvl_usd >= 50_000_000) score += 10;
  if (age !== null && age >= 180) score += 10;
  return Math.min(100, score);
}

function riskFlagsFor(p: SnapshotProtocol, age: number | null): string[] {
  const flags: string[] = [];
  if (p.change_7d === null) flags.push('7d growth unavailable');
  else if (p.change_7d <= -20) flags.push('sharp TVL contraction');
  else if (p.change_7d < -10) flags.push('TVL contracting');
  else if (Math.abs(p.change_7d) > 50) flags.push('growth may be transient');
  if (age === null) flags.push('listing age unknown');
  else if (age < 90) flags.push('short operating history');
  else if (age > 1_095) flags.push('long-running without a recorded token');
  if (p.tvl_usd < 50_000_000) flags.push('below watchlist TVL floor');
  if (weeklyCostFor(p) >= 20) flags.push('high network fees');
  return flags.slice(0, 3);
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `ENTER — supply 80% of the $${capital} budget as a stable asset to ${name} on ${chain}; borrow no more than 10%, repay it after 24 hours, and retain the supply receipt.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `ENTER — place 80% of the $${capital} budget in ${name}'s deepest non-leveraged pool on ${chain}, split 50/50, and retain 20% liquid for fees and rebalancing.`;
  if (c.includes('bridge')) return `ENTER — move 80% of the $${capital} budget through ${name} to ${chain}, complete one 10% round trip, and retain 20% as a gas and exit reserve.`;
  if (c.includes('staking') || c.includes('restak')) return `ENTER — stake 80% of the $${capital} budget through ${name} on ${chain}, retain 20% liquid, and record the receipt-token balance without adding leverage.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `ENTER — deposit 50% of the $${capital} budget as margin on ${name}, trade a hedged position below 25% notional, close it in the same session, and leave the remaining margin deposited.`;
  if (c.includes('prediction')) return `ENTER — fund ${name} with 50% of the $${capital} budget, place one position capped at 10%, and keep the remainder liquid for exit.`;
  if (c.includes('payment')) return `ENTER — fund a dedicated ${name} wallet or channel with at most 20% of the $${capital} budget on ${chain}, complete three small payments to distinct destinations, and retain the remaining 80% for fees and exit.`;
  if (c.includes('curator') || c.includes('allocator')) return `ENTER — deposit 80% of the $${capital} budget into ${name}'s largest stable-asset vault on ${chain}, retain 20% liquid, and record the vault-share balance.`;
  if (c.includes('stable')) return `ENTER — mint or deposit 80% of the $${capital} budget through ${name} on ${chain}, complete one small redemption, and retain 20% for exit.`;
  if (c.includes('rwa')) return `ENTER — confirm official eligibility first, then place at most 80% of the $${capital} budget in ${name}'s lowest-duration yield asset on ${chain}; never bypass access or identity checks.`;
  if (c.includes('insurance')) return `ENTER — buy cover from ${name} on ${chain} with no more than 50% of the $${capital} budget and retain the policy receipt through expiry.`;
  return `ENTER — deposit 80% of the $${capital} budget into ${name} on ${chain}, keep 20% liquid for fees and exit, and record the receipt balance.`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived from
 * the protocol's own record (category, chains, TVL, age), never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const weeklyCost = weeklyCostFor(p);
  const weeks = Math.ceil(hold / 7);
  const totalFees = weeklyCost * (weeks + 2);
  const action = actionFor(p, capital, chain);
  return [
    {
      text: `VERIFY — open ${p.name}'s official documentation, match the ${chain} network and official app or contract address when applicable, review withdrawal terms, and save those facts in the activity log before connecting a dedicated wallet.`,
      cost: '$0; do not sign or fund yet',
      time: '15 minutes once before entry',
    },
    {
      text: action,
      cost: `$${capital} working-capital cap plus about $${weeklyCost} network cost`,
      time: '20 minutes to execute, confirm, and log',
    },
    {
      text: `PROVE ACTIVITY — once each week, change the position by 5% using the same category action, then record the transaction hash, before/after balance, fee, points, and any governance action.`,
      cost: `about $${weeklyCost} each week; $${weeklyCost * weeks} across ${weeks} checks`,
      time: `12 minutes weekly for ${weeks} weeks`,
    },
    {
      text: `CONTROL RISK — cap protocol exposure at $${capital}; exit immediately if value falls 8%, withdrawals pause, the official channel reports an incident, or the contract address changes unexpectedly.`,
      cost: `reserve $${weeklyCost} for an emergency exit`,
      time: '3 minutes to configure, then check with each weekly action',
    },
    {
      text: `HOLD — keep the qualifying position for ${hold} days without exceeding the budget; compare points earned, fees paid, position value, and withdrawal liquidity in the same log.`,
      cost: `$${capital} remains at risk; total planned fees are capped near $${totalFees}`,
      time: `${hold} calendar days`,
    },
    {
      text: `EXIT — on day ${hold}, capture the official points balance and evidence log, withdraw through the same verified app, revoke approvals, and ignore any unsolicited claim link or fee request.`,
      cost: `about $${weeklyCost} to exit; $${capital + totalFees} maximum planned cash envelope`,
      time: '20 minutes for evidence, withdrawal, and approval cleanup',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

function launchScoreFor(row: BoardRow, confidence: number): number {
  const scale = Math.min(30, Math.max(0, (Math.log10(Math.max(1, row.tvl_usd)) - 6) * 10));
  const growth = Math.min(40, Math.max(-20, row.change_7d ?? 0));
  const momentum = ((growth + 20) / 60) * 25;
  const age = row.age_days;
  const maturity = age === null ? 8 : age < 90 ? 8 : age < 365 ? 18 : age <= 1_095 ? 25 : 15;
  return Math.round(Math.min(100, scale + momentum + maturity + confidence * 0.2));
}

function riskLevelFor(p: SnapshotProtocol, age: number | null, flags: string[]): 'measured' | 'elevated' | 'high' {
  if ((p.change_7d ?? 0) <= -20 || Math.abs(p.change_7d ?? 0) > 100 || (age === null && p.change_7d === null)) return 'high';
  if (flags.length >= 2 || (age !== null && age < 90)) return 'elevated';
  return 'measured';
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow, snapshot: Snapshot, fittedOdds: FittedOddsModel, watchlist: Set<string> = new Set()): RadarRow {
  const protocol: SnapshotProtocol = {
    slug: row.slug, name: row.name, category: row.category, chains: row.chains,
    tvl_usd: row.tvl_usd, change_7d: row.change_7d, mcap_usd: row.mcap_usd,
    listed_at: row.listed_at, gecko_id: row.gecko_id, symbol: row.symbol,
  };
  const confidence = confidenceFor(protocol, row.age_days);
  const flags = riskFlagsFor(protocol, row.age_days);
  const changeVolatility = Math.min(0.2, Math.abs(row.change_7d ?? 0) / 500);
  const uncertainty = Math.min(0.45, 0.15 + (100 - confidence) / 250 + changeVolatility);
  const weeklyCost = weeklyCostFor(protocol);
  const holdDays = holdDaysFor(row.age_days);
  const launchScore = launchScoreFor(row, confidence);
  const launchProbability = predictOdds(protocol, snapshot, fittedOdds, MODEL);
  const expectedValue = Math.round(row.implied_value_usd * launchProbability);
  const totalFees = weeklyCost * (Math.ceil(holdDays / 7) + 2);
  const carryCost = capitalFor(protocol) * MODEL.carry_rate * holdDays / 365;
  const totalDrag = totalFees + carryCost;
  const breakEvenPpm = Math.max(1, Math.round((totalDrag / Math.max(1, expectedValue)) * 1_000_000));
  // A farm cannot earn the protocol's whole token value. Model a transparent pro-rata claim on a
  // 10% community pool against at most $2m of active qualifying capital, capped at 0.025% of the pool.
  // The cap keeps tiny protocols from producing fantasy rewards; the active-base ceiling avoids
  // pretending every dollar of passive TVL earns points.
  const activeCapitalBase = Math.min(protocol.tvl_usd, 2_000_000);
  const participationShare = Math.min(0.00025, capitalFor(protocol) / Math.max(1, activeCapitalBase));
  const expectedReward = expectedValue * 0.10 * participationShare;
  const activityHours = 0.83 + Math.ceil(holdDays / 7) * 0.2;
  const netReward = expectedReward - totalDrag;
  const netPerHour = netReward / activityHours;
  const needsParticipationProof = /(payment|chain|infrastructure)/i.test(protocol.category ?? '');
  const verdict: 'FARM' | 'THIN' | 'SKIP' = netPerHour < 0 ? 'SKIP' : needsParticipationProof || netPerHour < 12 ? 'THIN' : 'FARM';
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    peer_group: peerGroup(row.category),
    launch_probability: round4(launchProbability),
    expected_launch_value_usd: expectedValue,
    carry_cost_usd: round2(carryCost),
    total_drag_usd: round2(totalDrag),
    break_even_share_ppm: breakEvenPpm,
    expected_reward_usd: round2(expectedReward),
    net_reward_usd: round2(netReward),
    activity_hours: round2(activityHours),
    net_value_per_hour_usd: round2(netPerHour),
    farm_verdict: verdict,
    confidence_score: confidence,
    confidence_label: confidence >= 85 ? 'high' : confidence >= 68 ? 'medium' : 'speculative',
    momentum_score: Math.round(Math.min(100, Math.max(0, 50 + (row.change_7d ?? 0)))),
    launch_score: launchScore,
    risk_level: riskLevelFor(protocol, row.age_days, flags),
    value_low_usd: Math.max(1, Math.round(row.implied_value_usd * (1 - uncertainty))),
    value_high_usd: Math.round(row.implied_value_usd * (1 + uncertainty)),
    in_watchlist: watchlist.has(row.slug),
    capital_usd: capitalFor(protocol),
    hold_days: holdDays,
    weekly_cost_usd: weeklyCost,
    total_fee_budget_usd: totalFees,
    risk_flags: flags,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const fitted = fitPeerModel(snapshot, liveAnchors(snapshot), model);
  const fittedOdds = fitOddsModel(snapshot, oddsRows(snapshot), model);
  const validation = validatePeerModel(snapshot, model);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const watchlist = new Set(snapshot.watchlist);
  const ranked = new Set(board.map((row) => row.slug));
  const anchorSlugs = new Set(liveAnchors(snapshot).map((p) => p.slug));
  const liveAnchorCount = anchorSlugs.size;
  const setAside = snapshot.protocols.filter((p) => !ranked.has(p.slug) && !anchorSlugs.has(p.slug) && (p.category === 'CEX' || VERSIONED.test(p.name) || STRUCTURAL_SET_ASIDE.test(p.category ?? ''))).length;
  const otherPreToken = snapshot.protocols.length - board.length - liveAnchorCount - setAside;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    fitted_model: fitted,
    fitted_odds: fittedOdds,
    validation,
    universe: {
      total: snapshot.protocols.length,
      ranked_pre_token: board.length,
      live_token_anchors: liveAnchorCount,
      set_aside: setAside,
      other_pre_token: otherPreToken,
    },
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map((row) => radarRow(row, snapshot, fittedOdds, watchlist)),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

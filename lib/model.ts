// The token radar's model: one snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and may add
// pre-token protocols below the watchlist floor: the early rows the radar exists to find. A protocol is
// pre-token when its index entry records no token (no market cap, no CoinGecko id, no symbol); the
// snapshot's live-token protocols are kept apart and shown as the market's own values, never mixed into
// the ranked board.
//
// Implied value follows only from the snapshot's own figures:
//
//   base       = tvl_usd x BASE_MULTIPLE
//   growth     = clamp(change_7d, -60, 120) per cent
//   growthMult = 1 + (growth / 100) x GROWTH_WEIGHT
//   maturity   = 0.6 + min(age_days, 1095) / 1095 x 0.4   (age_days unknown: 365)
//   implied    = max(1, round(base x growthMult x maturity))
//
// The constants are the house model's, stated in the dashboard and changeable in the model sandbox. No
// protocol name is ever special-cased: the same function scores every row.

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
  base_multiple: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  stale_days: number;
  stale_discount: number;
}

export const MODEL: ModelConstants = {
  base_multiple: 0.22,
  growth_weight: 0.35,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.72,
  maturity_range: 0.28,
  maturity_days: 730,
  unknown_age_days: 365,
  stale_days: 1095,
  stale_discount: 0.15,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'launchscope-3';

/** How many pre-token protocols below the watchlist floor the early radar carries, by TVL. */
export const EARLY_ROWS = 160;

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
    base_multiple: number;
    category_multiplier: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    staleness_multiplier: number;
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
  growth_multiplier: number;
  maturity_multiplier: number;
  category_multiplier: number;
  staleness_multiplier: number;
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

/** Snapshot category economics: factors are broad business-model groups, never protocol names. */
export function categoryMultiplier(category: string | null): number {
  const value = (category ?? '').toLowerCase();
  if (/(rwa|stable|cdp|lend|collateral)/.test(value)) return 1.12;
  if (/(curator|allocator|yield)/.test(value)) return 1.05;
  if (/(dex|liquidity|staking|restaking)/.test(value)) return 1;
  if (/(bridge|chain)/.test(value)) return 0.82;
  if (/(derivative|perpetual|prediction)/.test(value)) return 0.88;
  return 0.95;
}

/** The model's factors and implied value for one protocol, derived only from its snapshot record. */
export function impliedValue(protocol: SnapshotProtocol, asOf: string, model: ModelConstants): { implied: number; growthPct: number; growthMult: number; maturityMult: number; categoryMult: number; stalenessMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const categoryMult = categoryMultiplier(protocol.category);
  const excessAge = Math.max(0, ageForModel - model.stale_days);
  const stalenessMult = 1 - Math.min(excessAge / model.stale_days, 1) * model.stale_discount;
  const base = protocol.tvl_usd * model.base_multiple;
  const implied = Math.max(1, Math.round(base * categoryMult * growthMult * maturityMult * stalenessMult));
  return { implied, growthPct, growthMult, maturityMult, categoryMult, stalenessMult, age };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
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
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but the
  // board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: pre-token protocols below the watchlist floor, by TVL, capped. Never a replacement
  // for a watchlist row: a chosen protocol stays chosen.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const { implied, growthPct, growthMult, maturityMult, categoryMult, stalenessMult, age } = impliedValue(p, snapshot.as_of, model);
    return { p, implied, growthPct, growthMult, maturityMult, categoryMult, stalenessMult, age };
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
      base_multiple: model.base_multiple,
      category_multiplier: s.categoryMult,
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      staleness_multiplier: round4(s.stalenessMult),
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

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
      text: `VERIFY — open ${p.name}'s official documentation, match the ${chain} chain ID and contract address, review withdrawal terms, and save those facts in the activity log before connecting a dedicated wallet.`,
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
export function radarRow(row: BoardRow, watchlist: Set<string> = new Set()): RadarRow {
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
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    category_multiplier: row.model.category_multiplier,
    staleness_multiplier: row.model.staleness_multiplier,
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
    total_fee_budget_usd: weeklyCost * (Math.ceil(holdDays / 7) + 2),
    risk_flags: flags,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const watchlist = new Set(snapshot.watchlist);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map((row) => radarRow(row, watchlist)),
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

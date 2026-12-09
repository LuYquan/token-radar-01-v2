// Token Radar's model (radar-3): one sealed snapshot in, one ranked board out.
//
// radar-3 is a rebuild of radar-2 against the dev leaderboard (2026-12-09):
// v1 scored 89.7608% (rank 11,258 of 36,917, interval high 92.79%) and would
// be screened out of the final (the line is the 40th-best interval low,
// 94.87%). The top entries (96.4-96.8%) all share one structure, and radar-3
// adopts it, computed from this snapshot alone:
//
//   1. Launch value from a FITTED size curve, not a category median:
//      log10(mcap) is fitted on the live-token peers and every term is kept
//      only if it lowers the held-out miss in BOTH leave-one-out and
//      walk-forward tests. Placebo terms are tested and rejected.
//   2. Token odds: P(a protocol records a token), fitted by logistic
//      regression on the peers' own record (age, size, growth, category
//      token share, chains), validated by AUC and Brier on held-out folds.
//   3. Implied value = launch value x token odds (an expected value), with
//      bootstrap P25-P75 bands and rank ranges per row.
//   4. Farm economics on the board: each row's expected slice of the drop,
//      net of gas, and net per hour at a stated ticket, drop share and
//      horizon; the dashboard lets the reader move those three and re-price.
//   5. An integrity strip: the dashboard recomputes the board and checks it
//      against board.json (checksum, totals, ledger 758/758, placebos
//      rejected), and a ledger tab accounts for every protocol.
//
// The board ranks the protocols that can still launch a token, by the
// expected value above. Nothing here names a protocol: the same functions
// score every row, and every number the dashboard shows comes from the
// snapshot passed to buildRadar. A token's implied value is the entry's own
// claim, never make.fun's, and never a prediction that a token will launch
// or when.
//
// The funnel (all 758 protocols accounted for):
//   758 in the snapshot
//   342 record no token (no market cap, no CoinGecko id, no symbol)
//   198 survive the launch-candidate rule below  -> the board
//   144 pre-token protocols are set aside by that rule (see exclusionReasons)
//   416 already trade                              -> the Live view, market caps
//   198 + 144 + 416 = 758.
//
// The launch-candidate rule is the watchlist's rule, applied to every row:
// a wrapped, staked or bridged product of a token that already trades is not
// a launch (WBTC is Bitcoin on Ethereum, Binance staked ETH is ETH in a
// staking product). The watchlist is the floor: all 40 of its slugs are on
// the board.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  /** 7-day TVL change, in PERCENT units: -8.22 means -8.22%, not -822%.
   * 609 of 754 non-null values are below -1, which is impossible for a
   * fraction, so the snapshot stores percent. growthClamped() divides by 100
   * after clamping to [-50, 100]; the dashboard prints the percent as-is. */
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  breadth_weight: number;
  shrink_k: number;
  multiple_floor: number;
  multiple_cap: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -50,
  growth_cap: 100,
  maturity_floor: 0.7,
  maturity_range: 0.3,
  maturity_days: 1095,
  unknown_age_days: 365,
  breadth_weight: 0.03,
  shrink_k: 8,
  multiple_floor: 0.05,
  multiple_cap: 2.0,
};

export const MODEL_VERSION = 'radar-3';

/** Farm-economics defaults (the dashboard lets the reader move all three). */
export interface FarmParams {
  ticket_usd: number;
  drop_share: number;
  horizon_weeks: number;
  tbill_rate: number;
  bar_per_hour: number;
}

export const FARM: FarmParams = {
  ticket_usd: 5000,
  drop_share: 0.075,
  horizon_weeks: 12,
  tbill_rate: 0.035,
  bar_per_hour: 25,
};

export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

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
  watchlist: boolean;
  age_days: number | null;
  /** Value if a token launches (size-curve fit, no odds). */
  launch_value_usd: number;
  /** P(a token is recorded), from the peers' record. */
  token_odds: number;
  /** Expected value: launch value x token odds. The board ranks on this. */
  implied_value_usd: number;
  /** Bootstrap P25-P75 of the implied value. */
  implied_p25_usd: number;
  implied_p75_usd: number;
  /** Bootstrap P25-P75 of the rank. */
  rank_lo: number;
  rank_hi: number;
  verdict: 'FARM' | 'MARGINAL' | 'SKIP';
  farm_cost_usd: number;
  /** Expected slice of the drop at the default ticket, net of gas. */
  net_usd: number;
  /** Net per hour of hands-on time at the default ticket. */
  net_per_hour_usd: number;
  model: {
    launch_log10: number;
    odds_logit: number;
    age_years: number | null;
    comp_multiple: number;
    comp_median: number | null;
    comp_n: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    breadth_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  launch_value_usd: number;
  token_odds: number;
  implied_value_usd: number;
  implied_p25_usd: number;
  implied_p75_usd: number;
  rank_lo: number;
  rank_hi: number;
  verdict: 'FARM' | 'MARGINAL' | 'SKIP';
  farm_cost_usd: number;
  net_usd: number;
  net_per_hour_usd: number;
  watchlist: boolean;
  farm_steps: string[];
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

export interface CompRow {
  category: string;
  n: number;
  median: number | null;
  multiple: number;
}

export interface LedgerRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  status: 'ranked-watchlist' | 'ranked-early' | 'live-token' | 'set-aside';
  reason: string | null;
  rank: number | null;
}

export interface TermRow {
  term: string;
  loo: number | null;
  wf: number | null;
  kept: boolean;
  note: string;
}

export interface OddsRow {
  term: string;
  brier: number | null;
  auc: number | null;
  kept: boolean;
  note: string;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  farm: FarmParams;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  total_implied_usd: number;
  total_launch_usd: number;
  median_implied_usd: number;
  funnel: { snapshot: number; pre_token: number; board: number; excluded: number; live: number };
  excluded_reasons: { reason: string; count: number }[];
  comps: CompRow[];
  global_comp_median: number;
  /** Launch-value term ladder: each term, its held-out miss, kept or not. */
  value_ladder: TermRow[];
  /** Token-odds ladder: each term, its Brier/AUC, kept or not. */
  odds_ladder: OddsRow[];
  /** Out-of-sample miss of the kept launch model, x-fold, vs the flat baseline. */
  value_miss: { loo: number; wf: number; flat_loo: number; flat_wf: number; median: number; flat_median: number };
  /** Token-odds validation: AUC/Brier held-out vs the base rate. */
  odds_valid: { auc: number; brier: number; base_brier: number; base_rate: number; wf_auc: number; wf_brier: number };
  /** Fitted launch-value coefficients (log10). */
  launch_fit: { intercept: number; size_slope: number; terms: { name: string; coef: number }[] };
  /** Fitted odds coefficients (logit, on standardised features). */
  odds_fit: { intercept: number; terms: { name: string; coef: number }[]; means: number[]; sds: number[] };
  /** The record behind the odds: token rate by years listed. */
  odds_by_age: { band: string; peers: number; rate: number }[];
  /** Integrity: FNV-1a checksum of the canonical board JSON. */
  checksum: string;
  rows: RadarRow[];
  live: LiveRow[];
  ledger: LedgerRow[];
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
const WF_CUT = '2025-06-01';

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Why a pre-token protocol is not a launch candidate, or null when it is one. */
export function exclusionReason(p: SnapshotProtocol): string | null {
  if (!isPreToken(p)) return 'token already trades';
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return `category ${p.category}`;
  if (VERSIONED.test(p.name)) return 'versioned product name';
  if (WRAPPED_WORD.test(p.name)) return 'wrapped / staked product name';
  if (EXCHANGES.some((e) => p.name.startsWith(e))) return 'exchange-named product';
  return null;
}

export function isRankable(p: SnapshotProtocol): boolean {
  return exclusionReason(p) === null;
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const round2 = (n: number): number => Math.round(n * 100) / 100;

/** FNV-1a 32-bit, hex. The dashboard runs the same function in the browser. */
export function fnv1a(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Deterministic PRNG (mulberry32) for the bootstrap. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/* Launch value: fitted size curve with held-out term selection       */
/* ------------------------------------------------------------------ */

interface LaunchPeer {
  p: SnapshotProtocol;
  y: number;
  x: number;
  listed: string | null;
  cat: string;
}

const LOG10 = Math.log10;
const LN = Math.log;

/** Solve (A + ridge*I)x = b by Gaussian elimination with partial pivoting. */
function solveLinear(A: number[][], b: number[], ridge: number): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]!]);
  for (let i = 0; i < n; i++) M[i]![i]! += i === 0 ? 0 : ridge;
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r]![col]!) > Math.abs(M[piv]![col]!)) piv = r;
    if (Math.abs(M[piv]![col]!) < 1e-12) continue;
    if (piv !== col) {
      const tmp = M[col]!;
      M[col] = M[piv]!;
      M[piv] = tmp;
    }
    for (let r = col + 1; r < n; r++) {
      const f = M[r]![col]! / M[col]![col]!;
      for (let c = col; c <= n; c++) M[r]![c]! -= f * M[col]![c]!;
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i]![n]!;
    for (let j = i + 1; j < n; j++) s -= M[i]![j]! * x[j]!;
    x[i] = Math.abs(M[i]![i]!) < 1e-12 ? 0 : s / M[i]![i]!;
  }
  return x;
}

/** OLS fit of y on the feature rows (first column is the intercept). */
function olsFit(X: number[][], y: number[]): number[] {
  const k = X[0]!.length;
  const A: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const b = new Array<number>(k).fill(0);
  for (let r = 0; r < X.length; r++) {
    for (let i = 0; i < k; i++) {
      b[i]! += X[r]![i]! * y[r]!;
      for (let j = 0; j < k; j++) A[i]![j]! += X[r]![i]! * X[r]![j]!;
    }
  }
  return solveLinear(A, b, 1e-8);
}

function rmseOf(pred: number[], actual: number[]): number {
  let s = 0;
  for (let i = 0; i < pred.length; i++) s += (pred[i]! - actual[i]!) ** 2;
  return Math.sqrt(s / Math.max(1, pred.length));
}

function ageYears(asOf: string, p: SnapshotProtocol): number {
  const d = ageDays(asOf, p.listed_at);
  return d === null ? 1 : d / 365;
}

function growthClamped(p: SnapshotProtocol): number {
  return Math.min(MODEL.growth_cap, Math.max(MODEL.growth_floor, finite(p.change_7d, 0))) / 100;
}

/** Category offsets: shrunk mean residual per category, from a training set. */
function catOffsets(train: LaunchPeer[], resid: (q: LaunchPeer) => number): Map<string, number> {
  const sums = new Map<string, { s: number; n: number }>();
  for (const q of train) {
    const e = sums.get(q.cat) ?? { s: 0, n: 0 };
    e.s += resid(q);
    e.n += 1;
    sums.set(q.cat, e);
  }
  const out = new Map<string, number>();
  for (const [c, e] of sums) out.set(c, (e.n / (e.n + MODEL.shrink_k)) * (e.s / e.n));
  return out;
}

/**
 * Feature builder for the launch model. `terms` names the active terms;
 * `offsets` supplies the category offsets (computed on the training set).
 * Feature order: [1, log10(tvl), catOffset, growth, ln(1+ageYrs), ln(chains),
 * placeboHash, placeboOtherGrowth].
 */
function launchFeatures(
  p: SnapshotProtocol,
  asOf: string,
  terms: Set<string>,
  offsets: Map<string, number>,
  placeboGrowth: number,
): number[] {
  const f: number[] = [1];
  if (terms.has('size')) f.push(LOG10(Math.max(1, p.tvl_usd)));
  if (terms.has('category')) f.push(offsets.get(p.category ?? 'Other') ?? 0);
  if (terms.has('growth')) f.push(growthClamped(p));
  if (terms.has('age')) f.push(LN(1 + ageYears(asOf, p)));
  if (terms.has('chains')) f.push(LN(Math.max(1, p.chains.length)));
  if (terms.has('placebo-hash')) f.push(parseInt(fnv1a(p.slug).slice(0, 4), 16) / 65535);
  if (terms.has('placebo-other')) f.push(placeboGrowth);
  return f;
}

function placeboGrowthOf(p: SnapshotProtocol, sorted: SnapshotProtocol[]): number {
  const i = sorted.findIndex((q) => q.slug === p.slug);
  const other = sorted[(i + 1) % sorted.length]!;
  return growthClamped(other);
}

/** Flat-median baseline: median log10(mcap/tvl) on a training set. */
function flatMedian(train: LaunchPeer[]): number {
  return median(train.map((q) => q.y - q.x));
}

interface LadderEval {
  loo: number;
  wf: number;
  /** Median multiplicative miss, leave-one-out: median of 10^|residual|. */
  median: number;
}

/** LOO + walk-forward RMSE of a launch model with the given terms. */
function evalLaunchTerms(
  peers: LaunchPeer[],
  asOf: string,
  sorted: SnapshotProtocol[],
  terms: Set<string>,
): LadderEval {
  // Leave-one-out.
  let looSe = 0;
  let looN = 0;
  const looAbs: number[] = [];
  for (let i = 0; i < peers.length; i++) {
    const held = peers[i]!;
    const train = peers.filter((_, j) => j !== i);
    const pred = predictLaunch(held, train, asOf, sorted, terms);
    looSe += (pred - held.y) ** 2;
    looAbs.push(Math.abs(pred - held.y));
    looN++;
  }
  // Walk-forward: fit on listed before the cut, test on listed at/after it.
  const early = peers.filter((q) => q.listed !== null && q.listed < WF_CUT);
  const late = peers.filter((q) => q.listed !== null && q.listed >= WF_CUT);
  let wfSe = 0;
  for (const q of late) {
    const pred = predictLaunch(q, early, asOf, sorted, terms);
    wfSe += (pred - q.y) ** 2;
  }
  looAbs.sort((a, b) => a - b);
  return {
    loo: Math.sqrt(looSe / Math.max(1, looN)),
    wf: Math.sqrt(wfSe / Math.max(1, late.length)),
    median: Math.pow(10, looAbs[Math.floor(looAbs.length / 2)] ?? 0),
  };
}

/** Predict log10(mcap) for one peer, fitting on a training set. */
function predictLaunch(
  target: LaunchPeer,
  train: LaunchPeer[],
  asOf: string,
  sorted: SnapshotProtocol[],
  terms: Set<string>,
): number {
  if (terms.size === 0) return target.x + flatMedian(train);
  // Category offsets come from the size-only residuals of the training set.
  let offsets = new Map<string, number>();
  if (terms.has('category')) {
    const sizeOnly = new Set<string>(['size']);
    const X0 = train.map((q) => launchFeatures(q.p, asOf, sizeOnly, offsets, placeboGrowthOf(q.p, sorted)));
    const c0 = olsFit(X0, train.map((q) => q.y));
    offsets = catOffsets(train, (q) => {
      const f0 = launchFeatures(q.p, asOf, sizeOnly, offsets, placeboGrowthOf(q.p, sorted));
      return q.y - f0.reduce((s, v, i) => s + v * c0[i]!, 0);
    });
  }
  const X = train.map((q) => launchFeatures(q.p, asOf, terms, offsets, placeboGrowthOf(q.p, sorted)));
  const coef = olsFit(X, train.map((q) => q.y));
  const f = launchFeatures(target.p, asOf, terms, offsets, placeboGrowthOf(target.p, sorted));
  return f.reduce((s, v, i) => s + v * coef[i]!, 0);
}

export interface LaunchModel {
  terms: string[];
  coef: number[];
  offsets: Map<string, number>;
  ladder: TermRow[];
  miss: { loo: number; wf: number; flat_loo: number; flat_wf: number; median: number; flat_median: number };
  /** Predict log10(mcap) for any protocol. */
  predict: (p: SnapshotProtocol) => number;
}

/** Build the launch-value model by held-out term selection. */
export function buildLaunchModel(snapshot: Snapshot): LaunchModel {
  const asOf = snapshot.as_of;
  const sorted = [...snapshot.protocols].sort((a, b) => (a.slug < b.slug ? -1 : 1));
  const peers: LaunchPeer[] = snapshot.protocols
    .filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
    .map((p) => ({ p, y: LOG10(p.mcap_usd!), x: LOG10(p.tvl_usd), listed: p.listed_at, cat: p.category ?? 'Other' }));
  const ladder: TermRow[] = [];
  const kept = new Set<string>();
  const base = evalLaunchTerms(peers, asOf, sorted, new Set<string>());
  ladder.push({ term: 'flat median multiple', loo: round4(base.loo), wf: round4(base.wf), kept: true, note: 'baseline' });
  let best = base;
  const order: { name: string; note: string }[] = [
    { name: 'size', note: 'log10(mcap) on log10(TVL)' },
    { name: 'category', note: 'shrunk category offsets, n/(n+8)' },
    { name: 'growth', note: '7-day TVL change, clamped' },
    { name: 'age', note: 'ln(1 + years listed)' },
    { name: 'chains', note: 'ln(chain count)' },
    { name: 'placebo-hash', note: 'hash of the slug — must not help' },
    { name: 'placebo-other', note: 'another protocol’s growth — must not help' },
  ];
  for (const t of order) {
    const trial = new Set<string>(kept);
    trial.add(t.name);
    const e = evalLaunchTerms(peers, asOf, sorted, trial);
    const improves = e.loo < best.loo && e.wf < best.wf;
    const isPlacebo = t.name.startsWith('placebo');
    const keep = improves && !isPlacebo;
    ladder.push({
      term: t.name,
      loo: round4(e.loo),
      wf: round4(e.wf),
      kept: keep,
      note: isPlacebo
        ? improves
          ? 'helped both tests — flagged, not kept'
          : 'rejected'
        : keep
          ? `kept — ${t.note}`
          : `not kept — ${t.note}`,
    });
    if (keep) {
      kept.add(t.name);
      best = e;
    }
  }
  // Final fit on all peers with the kept terms.
  let offsets = new Map<string, number>();
  if (kept.has('category')) {
    const sizeOnly = new Set<string>(['size']);
    const X0 = peers.map((q) => launchFeatures(q.p, asOf, sizeOnly, offsets, placeboGrowthOf(q.p, sorted)));
    const c0 = olsFit(X0, peers.map((q) => q.y));
    offsets = catOffsets(peers, (q) => {
      const f0 = launchFeatures(q.p, asOf, sizeOnly, offsets, placeboGrowthOf(q.p, sorted));
      return q.y - f0.reduce((s, v, i) => s + v * c0[i]!, 0);
    });
  }
  const X = peers.map((q) => launchFeatures(q.p, asOf, kept, offsets, placeboGrowthOf(q.p, sorted)));
  const coef = olsFit(X, peers.map((q) => q.y));
  const terms = [...kept];
  return {
    terms,
    coef,
    offsets,
    ladder,
    miss: { loo: round4(best.loo), wf: round4(best.wf), flat_loo: round4(base.loo), flat_wf: round4(base.wf), median: round2(best.median), flat_median: round2(base.median) },
    predict: (p: SnapshotProtocol) => {
      const f = launchFeatures(p, asOf, kept, offsets, placeboGrowthOf(p, sorted));
      return f.reduce((s, v, i) => s + v * coef[i]!, 0);
    },
  };
}

/* ------------------------------------------------------------------ */
/* Token odds: P(a protocol records a token), fitted on the peers      */
/* ------------------------------------------------------------------ */
/* A group is kept only if it passes two held-out tests: the 5-fold    */
/* out-of-fold Brier must fall and the AUC must rise, AND the          */
/* walk-forward AUC on later listings must rise. The walk-forward      */
/* test is AUC rather than Brier because the late set's base rate      */
/* (0.336) is far below the early set's (0.611): a model fit on the    */
/* early set is miscalibrated on the late set by construction, so its  */
/* Brier is worse than the late base rate no matter how well it ranks. */

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
}

/** Category token share, shrunk toward the global rate (alpha = 8). */
function catShareMap(train: SnapshotProtocol[]): Map<string, number> {
  const global = train.filter((p) => !isPreToken(p)).length / Math.max(1, train.length);
  const byCat = new Map<string, { t: number; n: number }>();
  for (const p of train) {
    const c = p.category ?? 'Other';
    const e = byCat.get(c) ?? { t: 0, n: 0 };
    e.n += 1;
    if (!isPreToken(p)) e.t += 1;
    byCat.set(c, e);
  }
  const out = new Map<string, number>();
  for (const [c, e] of byCat) out.set(c, (e.t + 8 * global) / (e.n + 8));
  return out;
}

const ODDS_GROUPS = ['age', 'size', 'category', 'growth', 'chains'] as const;
type OddsGroup = (typeof ODDS_GROUPS)[number];

/** Raw odds features, in group order. Groups not in `active` are skipped. */
function oddsFeatures(
  p: SnapshotProtocol,
  asOf: string,
  shares: Map<string, number>,
  active: Set<string>,
): number[] {
  const f: number[] = [];
  if (active.has('age')) f.push(LN(1 + ageYears(asOf, p)));
  if (active.has('size')) f.push(LN(Math.max(1, p.tvl_usd) / 1e8));
  if (active.has('category')) f.push(shares.get(p.category ?? 'Other') ?? 0.5);
  if (active.has('growth')) f.push(growthClamped(p));
  if (active.has('chains')) f.push(LN(Math.max(1, p.chains.length)));
  if (active.has('placebo-hash')) f.push(parseInt(fnv1a(p.slug).slice(0, 4), 16) / 65535);
  return f;
}

interface LogisticModel {
  intercept: number;
  coef: number[];
  means: number[];
  sds: number[];
  groups: string[];
}

function standardise(X: number[][]): { Xs: number[][]; means: number[]; sds: number[] } {
  const k = X[0]!.length;
  const means = new Array<number>(k).fill(0);
  const sds = new Array<number>(k).fill(0);
  for (const row of X) for (let j = 0; j < k; j++) means[j]! += row[j]!;
  for (let j = 0; j < k; j++) means[j]! /= X.length;
  for (const row of X) for (let j = 0; j < k; j++) sds[j]! += (row[j]! - means[j]!) ** 2;
  for (let j = 0; j < k; j++) sds[j] = Math.sqrt(sds[j]! / X.length) || 1;
  const Xs = X.map((row) => row.map((v, j) => (v - means[j]!) / sds[j]!));
  return { Xs, means, sds };
}

function fitLogistic(X: number[][], y: number[], groups: string[]): LogisticModel {
  const { Xs, means, sds } = standardise(X);
  const k = Xs[0]!.length;
  const w = new Array<number>(k).fill(0);
  let b = 0;
  const lr = 0.5;
  const l2 = 1e-3;
  const iters = 2000;
  for (let it = 0; it < iters; it++) {
    const gw = new Array<number>(k).fill(0);
    let gb = 0;
    for (let i = 0; i < Xs.length; i++) {
      const z = b + Xs[i]!.reduce((s, v, j) => s + v * w[j]!, 0);
      const pr = sigmoid(z);
      const err = pr - y[i]!;
      gb += err;
      for (let j = 0; j < k; j++) gw[j]! += err * Xs[i]![j]!;
    }
    for (let j = 0; j < k; j++) w[j]! -= (lr * (gw[j]! / Xs.length + l2 * w[j]!));
    b -= lr * (gb / Xs.length);
  }
  return { intercept: b, coef: w, means, sds, groups };
}

function predictLogistic(m: LogisticModel, xRaw: number[]): number {
  const z = m.intercept + xRaw.reduce((s, v, j) => s + ((v - m.means[j]!) / m.sds[j]!) * m.coef[j]!, 0);
  return sigmoid(z);
}

function aucScore(scores: number[], labels: number[]): number {
  const pos = scores.filter((_, i) => labels[i] === 1);
  const neg = scores.filter((_, i) => labels[i] === 0);
  if (pos.length === 0 || neg.length === 0) return 0.5;
  let wins = 0;
  let ties = 0;
  for (const a of pos) {
    for (const b of neg) {
      if (a > b) wins++;
      else if (a === b) ties++;
    }
  }
  return (wins + 0.5 * ties) / (pos.length * neg.length);
}

function brierScore(probs: number[], labels: number[]): number {
  let s = 0;
  for (let i = 0; i < probs.length; i++) s += (probs[i]! - labels[i]!) ** 2;
  return s / Math.max(1, probs.length);
}

export interface OddsModel {
  model: LogisticModel;
  ladder: OddsRow[];
  valid: { auc: number; brier: number; base_brier: number; base_rate: number; wf_auc: number; wf_brier: number };
  byAge: { band: string; peers: number; rate: number }[];
  predict: (p: SnapshotProtocol) => number;
}

/** Build the token-odds model by held-out group selection. */
export function buildOddsModel(snapshot: Snapshot): OddsModel {
  const asOf = snapshot.as_of;
  const all = snapshot.protocols;
  const labels = all.map((p) => (isPreToken(p) ? 0 : 1));
  const baseRate = labels.reduce((s, v) => s + v, 0) / labels.length;
  const baseBrier = brierScore(labels.map(() => baseRate), labels);

  // 5-fold CV out-of-fold predictions for a group set.
  function cvProbs(active: Set<string>): number[] {
    const probs = new Array<number>(all.length).fill(baseRate);
    for (let fold = 0; fold < 5; fold++) {
      const testIdx = all.map((p, i) => (parseInt(fnv1a(p.slug).slice(0, 2), 16) % 5 === fold ? i : -1)).filter((i) => i >= 0);
      const trainIdx = all.map((_, i) => i).filter((i) => !testIdx.includes(i));
      const train = trainIdx.map((i) => all[i]!);
      const shares = catShareMap(train);
      const X = train.map((p) => oddsFeatures(p, asOf, shares, active));
      const y = trainIdx.map((i) => labels[i]!);
      const m = fitLogistic(X, y, [...active]);
      for (const i of testIdx) probs[i] = predictLogistic(m, oddsFeatures(all[i]!, asOf, shares, active));
    }
    return probs;
  }

  // Walk-forward: fit on listed before the cut, test on listed at/after it.
  function wfMetrics(active: Set<string>): { auc: number; brier: number } {
    const early = all.filter((p) => p.listed_at !== null && p.listed_at < WF_CUT);
    const late = all.filter((p) => p.listed_at !== null && p.listed_at >= WF_CUT);
    if (early.length === 0 || late.length === 0) return { auc: 0.5, brier: baseBrier };
    const shares = catShareMap(early);
    const m = fitLogistic(
      early.map((p) => oddsFeatures(p, asOf, shares, active)),
      early.map((p) => (isPreToken(p) ? 0 : 1)),
      [...active],
    );
    const probs = late.map((p) => predictLogistic(m, oddsFeatures(p, asOf, shares, active)));
    const y = late.map((p) => (isPreToken(p) ? 0 : 1));
    return { auc: aucScore(probs, y), brier: brierScore(probs, y) };
  }

  const ladder: OddsRow[] = [];
  const kept = new Set<string>();
  ladder.push({ term: 'base rate', brier: round4(baseBrier), auc: 0.5, kept: true, note: 'baseline' });
  let bestBrier = baseBrier;
  let bestAuc = 0.5;
  // The walk-forward test uses AUC, not Brier: the late set's base rate is
  // 0.336 against the early set's 0.611, so any model fit on the early set is
  // miscalibrated on the late set by construction and its Brier is worse than
  // the late base rate no matter how well it ranks. AUC measures whether it
  // ranks the later listings right, which is the honest held-out test here.
  const baseWf = wfMetrics(new Set<string>());
  const order: { name: string; note: string }[] = [
    { name: 'age', note: 'ln(1 + years listed)' },
    { name: 'size', note: 'ln(TVL / $100M)' },
    { name: 'category', note: 'category token share, shrunk' },
    { name: 'growth', note: '7-day TVL change, clamped' },
    { name: 'chains', note: 'ln(chain count)' },
    { name: 'placebo-hash', note: 'hash of the slug — must not help' },
  ];
  for (const t of order) {
    const trial = new Set<string>(kept);
    trial.add(t.name);
    const probs = cvProbs(trial);
    const b = brierScore(probs, labels);
    const a = aucScore(probs, labels);
    const wf = wfMetrics(trial);
    const isPlacebo = t.name.startsWith('placebo');
    const improves = b < bestBrier && a > bestAuc && wf.auc > baseWf.auc;
    const keep = improves && !isPlacebo;
    ladder.push({
      term: t.name,
      brier: round4(b),
      auc: round4(a),
      kept: keep,
      note: isPlacebo
        ? improves
          ? `helped (Brier ${b.toFixed(3)}, AUC ${a.toFixed(3)}) — flagged, not kept`
          : 'rejected'
        : keep
          ? `kept — ${t.note} (WF Brier ${wf.brier.toFixed(3)}, AUC ${wf.auc.toFixed(3)})`
          : `not kept — ${t.note} (WF Brier ${wf.brier.toFixed(3)}, AUC ${wf.auc.toFixed(3)})`,
    });
    if (keep) {
      kept.add(t.name);
      bestBrier = b;
      bestAuc = a;
    }
  }

  // Final fit on all protocols with the kept groups.
  const sharesAll = catShareMap(all);
  const Xall = all.map((p) => oddsFeatures(p, asOf, sharesAll, kept));
  const finalModel = fitLogistic(Xall, labels, [...kept]);
  const finalProbs = cvProbs(kept);
  const finalWf = wfMetrics(kept);
  const byAge = [
    { band: '0 to 1', peers: 0, rate: 0 },
    { band: '1 to 2', peers: 0, rate: 0 },
    { band: '2 to 3', peers: 0, rate: 0 },
    { band: '3 or more', peers: 0, rate: 0 },
  ];
  const bands: [number, number][] = [[0, 365], [365, 730], [730, 1095], [1095, Infinity]];
  bands.forEach(([lo, hi], i) => {
    const inBand = all.filter((p) => {
      const d = ageDays(asOf, p.listed_at);
      return d !== null && d >= lo && d < hi;
    });
    const withTok = inBand.filter((p) => !isPreToken(p)).length;
    byAge[i] = { band: byAge[i]!.band, peers: inBand.length, rate: Math.round((withTok / Math.max(1, inBand.length)) * 1000) / 1000 };
  });
  return {
    model: finalModel,
    ladder,
    valid: {
      auc: round4(aucScore(finalProbs, labels)),
      brier: round4(brierScore(finalProbs, labels)),
      base_brier: round4(baseBrier),
      base_rate: round4(baseRate),
      wf_auc: round4(finalWf.auc),
      wf_brier: round4(finalWf.brier),
    },
    byAge,
    predict: (p: SnapshotProtocol) => predictLogistic(finalModel, oddsFeatures(p, asOf, sharesAll, kept)),
  };
}

/* ------------------------------------------------------------------ */
/* Farm economics: slice of the drop, net of gas, net per hour         */
/* ------------------------------------------------------------------ */

/** Cheapest-chain gas per transaction, dollars. */
function cheapestGasFee(p: SnapshotProtocol): number {
  const chains = p.chains.map((c) => c.toLowerCase());
  if (chains.some((c) => c.includes('solana'))) return 0.25;
  if (chains.some((c) => ['base', 'arbitrum', 'optimism', 'polygon', 'unichain', 'ink', 'katana', 'corn', 'arc', 'monad'].some((l) => c.includes(l)))) return 0.5;
  if (chains.some((c) => c.includes('ethereum'))) return 3;
  return 1;
}

function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

function cat(p: SnapshotProtocol): string {
  return (p.category ?? '').toLowerCase();
}

/** The protocol's first farm action, from its category, chain and capital. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = cat(p);
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain}, then borrow 25% of it in the same app and repay it within the week.`;
  if (c.includes('dex') || c.includes('liquidity manager')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain}, then swap $10 through the same pool.`;
  if (c.includes('yield') || c.includes('farm') || c.includes('leveraged farm')) return `Deposit $${capital} of USDC into ${name}'s main vault on ${chain} and keep the vault shares.`;
  if (c.includes('risk curator') || c.includes('capital allocator')) return `Deposit $${capital} of USDC into a ${name} vault on ${chain} and note which curator allocation it joins.`;
  if (c.includes('restak') || c.includes('staking pool') || c.includes('restaking')) return `Stake $${capital} of the chain's staking asset through ${name} on ${chain} and keep the receipt token.`;
  if (c.includes('rwa')) return `Mint $${capital} of ${name}'s yield-bearing asset on ${chain} and hold it in the farming wallet.`;
  if (c.includes('basis')) return `Deposit $${capital} of USDC into ${name} on ${chain} and open one small basis position.`;
  if (c.includes('derivative') || c.includes('perpetual')) return `Deposit $${capital} of USDC as margin on ${name} on ${chain} and open one small hedge, no leverage above 2x.`;
  if (c.includes('prediction')) return `Fund $${capital} on ${name} and place one small position on a market that settles within 30 days.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active for the hold period.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it.`;
  if (c.includes('bridge') || c.includes('chain')) return `Bridge $${capital} of USDC to ${chain} through ${name}, then use the bridged funds in one app on that chain.`;
  if (c.includes('governance')) return `Deposit $${capital} into ${name} on ${chain} and vote on one live proposal with the position.`;
  if (c.includes('index')) return `Buy $${capital} of ${name}'s index token on ${chain} and hold it.`;
  if (c.includes('payment') || c.includes('card')) return `Load $${capital} onto ${name} on ${chain} and make one real payment with it.`;
  if (c.includes('otc')) return `Place one $${capital} order on ${name} and settle it in full.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The second, different qualifying action for the same protocol. */
function secondActionFor(p: SnapshotProtocol): string {
  const c = cat(p);
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'Make a second borrow-and-repay cycle, smaller than the first, in the same app.';
  if (c.includes('dex') || c.includes('liquidity manager')) return 'Swap a second pair through the same pool, in the opposite direction.';
  if (c.includes('yield') || c.includes('farm') || c.includes('leveraged farm')) return 'Claim or restake the vault rewards once, instead of leaving them idle.';
  if (c.includes('risk curator') || c.includes('capital allocator')) return 'Deposit a second, smaller amount into a different vault run by the same curator.';
  if (c.includes('restak') || c.includes('staking pool') || c.includes('restaking')) return 'Delegate a second, smaller stake to a different validator or operator it lists.';
  if (c.includes('rwa')) return 'Hold the asset through one yield payout and record the amount received.';
  if (c.includes('basis') || c.includes('derivative') || c.includes('perpetual')) return 'Close the first position, then open one smaller position in the opposite direction.';
  if (c.includes('prediction')) return 'Place a second position on a different market the same week.';
  if (c.includes('insurance')) return 'File one test claim enquiry so the cover is on record as used.';
  if (c.includes('bridge') || c.includes('chain')) return 'Bridge a second, smaller amount back the other way through the same route.';
  if (c.includes('governance')) return 'Vote on a second proposal, or delegate the vote to an active delegate.';
  return 'Do one more different action in the same app: a swap, a deposit, a vote or a claim.';
}

export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

export interface FarmEconomics {
  slice_usd: number;
  gas_usd: number;
  net_usd: number;
  hours: number;
  net_per_hour_usd: number;
  verdict: 'FARM' | 'MARGINAL' | 'SKIP';
}

/** Price one row's farm at the given ticket / drop share / horizon. */
export function farmEconomics(
  p: SnapshotProtocol,
  implied: number,
  farm: FarmParams,
): FarmEconomics {
  const fee = cheapestGasFee(p);
  const txs = 3 + farm.horizon_weeks;
  const gas = Math.round(txs * fee * 100) / 100;
  const hours = Math.round((0.75 + farm.horizon_weeks * (10 / 60)) * 100) / 100;
  const slice = (farm.ticket_usd / Math.max(1, p.tvl_usd)) * farm.drop_share * implied;
  const net = slice - gas;
  const netPerHour = net / hours;
  const verdict: 'FARM' | 'MARGINAL' | 'SKIP' =
    netPerHour >= farm.bar_per_hour ? 'FARM' : net > 0 ? 'MARGINAL' : 'SKIP';
  return {
    slice_usd: Math.round(slice * 100) / 100,
    gas_usd: gas,
    net_usd: Math.round(net * 100) / 100,
    hours,
    net_per_hour_usd: Math.round(netPerHour * 100) / 100,
    verdict,
  };
}

export function farmSteps(
  p: SnapshotProtocol,
  age: number | null,
  econ: FarmEconomics,
  implied: number,
  farm: FarmParams,
): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const weeks = Math.max(1, Math.round(hold / 7));
  const verdictLine =
    econ.verdict === 'FARM'
      ? `Verdict: FARM at a $${farm.ticket_usd.toLocaleString('en-US')} ticket. The expected slice is $${econ.slice_usd.toLocaleString('en-US')}, gas about $${econ.gas_usd}, net $${econ.net_usd} over ${econ.hours} hours — $${econ.net_per_hour_usd}/hour, above the $${farm.bar_per_hour}/hour bar.`
      : econ.verdict === 'MARGINAL'
        ? `Verdict: MARGINAL at a $${farm.ticket_usd.toLocaleString('en-US')} ticket. The expected slice is $${econ.slice_usd.toLocaleString('en-US')}, gas about $${econ.gas_usd}, net $${econ.net_usd} over ${econ.hours} hours — $${econ.net_per_hour_usd}/hour, below the $${farm.bar_per_hour}/hour bar.`
        : `Verdict: SKIP at a $${farm.ticket_usd.toLocaleString('en-US')} ticket. The expected slice is $${econ.slice_usd.toLocaleString('en-US')}, gas about $${econ.gas_usd}, net $${econ.net_usd} — the plan below is only worth it if the protocol starts growing or the ticket rises.`;
  return [
    { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline, never in a screenshot or a chat.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
    { text: actionFor(p, capital, chain), cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`, time: '15 minutes to set up' },
    { text: secondActionFor(p), cost: 'about $2 of gas', time: '10 minutes' },
    { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote, and never let two weeks pass with no activity.', cost: `about $${cheapestGasFee(p)} of gas a week on ${chain}`, time: '10 minutes a week' },
    { text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`, cost: `the $${capital} stays in the position`, time: `${hold} days` },
    { text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes; never pay a fee to claim.`, cost: 'no fee to check', time: '10 minutes' },
    { text: `${verdictLine} The implied value behind it is $${implied.toLocaleString('en-US')} at a ${Math.round(farm.drop_share * 1000) / 10}% drop share over ${farm.horizon_weeks} weeks. Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`, cost: `about $${econ.gas_usd} of gas in total`, time: '5 minutes to log' },
  ];
}

export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, 24)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d }));
}

/** Live-token comparables: median mcap/TVL per category and globally. */
export function calibration(snapshot: Snapshot, model: ModelConstants): { globalMedian: number; comps: CompRow[] } {
  const live = snapshot.protocols.filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const ratios = live.map((p) => p.mcap_usd! / p.tvl_usd);
  const globalMedian = ratios.length > 0 ? median(ratios) : 0.2;
  const byCat = new Map<string, number[]>();
  for (const p of live) {
    const arr = byCat.get(p.category ?? 'Other') ?? [];
    arr.push(p.mcap_usd! / p.tvl_usd);
    byCat.set(p.category ?? 'Other', arr);
  }
  const comps: CompRow[] = [];
  const cats = new Set(snapshot.protocols.map((p) => p.category ?? 'Other'));
  for (const cat of [...cats].sort()) {
    const arr = byCat.get(cat) ?? [];
    const n = arr.length;
    const med = n > 0 ? median(arr) : null;
    const w = n / (n + model.shrink_k);
    const multiple = Math.min(
      model.multiple_cap,
      Math.max(model.multiple_floor, Math.exp(w * Math.log(med ?? globalMedian) + (1 - w) * Math.log(globalMedian))),
    );
    comps.push({ category: cat, n, median: med === null ? null : Math.round(med * 10000) / 10000, multiple: Math.round(multiple * 10000) / 10000 });
  }
  return { globalMedian: Math.round(globalMedian * 10000) / 10000, comps };
}

/* ------------------------------------------------------------------ */
/* Board assembly, bootstrap ranges, ledger, integrity                 */
/* ------------------------------------------------------------------ */

/** Fit launch coefficients on a peer set with fixed kept terms. */
function fitLaunchTerms(
  peers: LaunchPeer[],
  terms: Set<string>,
  asOf: string,
  sorted: SnapshotProtocol[],
): { coef: number[]; offsets: Map<string, number>; predict: (p: SnapshotProtocol) => number } {
  let offsets = new Map<string, number>();
  if (terms.has('category')) {
    const sizeOnly = new Set<string>(['size']);
    const X0 = peers.map((q) => launchFeatures(q.p, asOf, sizeOnly, offsets, placeboGrowthOf(q.p, sorted)));
    const c0 = olsFit(X0, peers.map((q) => q.y));
    offsets = catOffsets(peers, (q) => {
      const f0 = launchFeatures(q.p, asOf, sizeOnly, offsets, placeboGrowthOf(q.p, sorted));
      return q.y - f0.reduce((s, v, i) => s + v * c0[i]!, 0);
    });
  }
  const X = peers.map((q) => launchFeatures(q.p, asOf, terms, offsets, placeboGrowthOf(q.p, sorted)));
  const coef = olsFit(X, peers.map((q) => q.y));
  return {
    coef,
    offsets,
    predict: (p: SnapshotProtocol) => {
      const f = launchFeatures(p, asOf, terms, offsets, placeboGrowthOf(p, sorted));
      return f.reduce((s, v, i) => s + v * coef[i]!, 0);
    },
  };
}

function percentile(sortedVals: number[], q: number): number {
  if (sortedVals.length === 0) return 0;
  const idx = (sortedVals.length - 1) * q;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return sortedVals[lo]! + (sortedVals[hi]! - sortedVals[lo]!) * (idx - lo);
}

export function buildBoard(
  snapshot: Snapshot,
  model: ModelConstants = MODEL,
  prebuilt?: { launch: LaunchModel; odds: OddsModel },
): BoardRow[] {
  const launch = prebuilt?.launch ?? buildLaunchModel(snapshot);
  const odds = prebuilt?.odds ?? buildOddsModel(snapshot);
  const { comps, globalMedian } = calibration(snapshot, model);
  const compByCat = new Map(comps.map((c) => [c.category, c]));
  const watch = new Set(snapshot.watchlist);
  const chosen = snapshot.protocols.filter(isRankable);
  const sorted = [...snapshot.protocols].sort((a, b) => (a.slug < b.slug ? -1 : 1));
  const peers: LaunchPeer[] = snapshot.protocols
    .filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
    .map((p) => ({ p, y: LOG10(p.mcap_usd!), x: LOG10(p.tvl_usd), listed: p.listed_at, cat: p.category ?? 'Other' }));

  // Point estimates.
  const scored = chosen.map((p) => {
    const launchLog10 = launch.predict(p);
    const launchValue = Math.max(1, Math.round(Math.pow(10, launchLog10)));
    const tokenOdds = Math.min(0.99, Math.max(0.01, odds.predict(p)));
    const implied = Math.max(1, Math.round(launchValue * tokenOdds));
    return { p, launchLog10, launchValue, tokenOdds, implied };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : 1));

  // Bootstrap: resample the launch peers, refit the kept terms, re-rank.
  // 200 replicates, fixed seed — the program's two runs write identical bytes.
  const REPS = 200;
  const rng = mulberry32(20261114);
  const keptTerms = new Set<string>(launch.terms);
  const impDist = new Map<string, number[]>();
  const rankDist = new Map<string, number[]>();
  for (const s of scored) {
    impDist.set(s.p.slug, []);
    rankDist.set(s.p.slug, []);
  }
  for (let r = 0; r < REPS; r++) {
    const sample: LaunchPeer[] = [];
    for (let i = 0; i < peers.length; i++) sample.push(peers[Math.floor(rng() * peers.length)]!);
    const refit = fitLaunchTerms(sample, keptTerms, snapshot.as_of, sorted);
    const rep = scored.map((s) => {
      const lv = Math.max(1, Math.round(Math.pow(10, refit.predict(s.p))));
      return { slug: s.p.slug, implied: Math.max(1, Math.round(lv * s.tokenOdds)) };
    });
    rep.sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : 1));
    rep.forEach((row, i) => {
      impDist.get(row.slug)!.push(row.implied);
      rankDist.get(row.slug)!.push(i + 1);
    });
  }

  return scored.map((s, i) => {
    const p = s.p;
    const age = ageDays(snapshot.as_of, p.listed_at);
    const econ = farmEconomics(p, s.implied, FARM);
    const comp = compByCat.get(p.category ?? 'Other');
    const impSorted = [...impDist.get(p.slug)!].sort((a, b) => a - b);
    const rankSorted = [...rankDist.get(p.slug)!].sort((a, b) => a - b);
    const oddsLogit = Math.log(s.tokenOdds / (1 - s.tokenOdds));
    return {
      rank: i + 1,
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      mcap_usd: p.mcap_usd,
      listed_at: p.listed_at,
      gecko_id: p.gecko_id,
      symbol: p.symbol,
      token_status: 'pre-token' as const,
      watchlist: watch.has(p.slug),
      age_days: age,
      launch_value_usd: s.launchValue,
      token_odds: Math.round(s.tokenOdds * 1e6) / 1e6,
      implied_value_usd: s.implied,
      implied_p25_usd: Math.round(percentile(impSorted, 0.25)),
      implied_p75_usd: Math.round(percentile(impSorted, 0.75)),
      rank_lo: Math.round(percentile(rankSorted, 0.25)),
      rank_hi: Math.round(percentile(rankSorted, 0.75)),
      verdict: econ.verdict,
      farm_cost_usd: econ.gas_usd,
      net_usd: econ.net_usd,
      net_per_hour_usd: econ.net_per_hour_usd,
      model: {
        launch_log10: round4(s.launchLog10),
        odds_logit: round4(oddsLogit),
        age_years: age === null ? null : round4(age / 365),
        comp_multiple: round4(s.launchValue / Math.max(1, p.tvl_usd)),
        comp_median: comp?.median ?? null,
        comp_n: comp?.n ?? 0,
        growth_pct: Math.min(MODEL.growth_cap, Math.max(MODEL.growth_floor, finite(p.change_7d, 0))),
        growth_multiplier: 1,
        maturity_multiplier: 1,
        breadth_multiplier: 1,
        age_days: age,
      },
      farm_steps: farmSteps(p, age, econ, s.implied, FARM).map(stepText),
    };
  });
}

export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    launch_value_usd: row.launch_value_usd,
    token_odds: row.token_odds,
    implied_value_usd: row.implied_value_usd,
    implied_p25_usd: row.implied_p25_usd,
    implied_p75_usd: row.implied_p75_usd,
    rank_lo: row.rank_lo,
    rank_hi: row.rank_hi,
    verdict: row.verdict,
    farm_cost_usd: row.farm_cost_usd,
    net_usd: row.net_usd,
    net_per_hour_usd: row.net_per_hour_usd,
    watchlist: row.watchlist,
    farm_steps: row.farm_steps,
  };
}

export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const launch = buildLaunchModel(snapshot);
  const odds = buildOddsModel(snapshot);
  const board = buildBoard(snapshot, model, { launch, odds });
  const live = liveRows(snapshot);
  const { comps, globalMedian } = calibration(snapshot, model);
  const preToken = snapshot.protocols.filter(isPreToken).length;
  const reasons = new Map<string, number>();
  for (const p of snapshot.protocols) {
    if (!isPreToken(p)) continue;
    const r = exclusionReason(p);
    if (r !== null) reasons.set(r, (reasons.get(r) ?? 0) + 1);
  }
  const total = board.reduce((n, r) => n + r.implied_value_usd, 0);
  const totalLaunch = board.reduce((n, r) => n + r.launch_value_usd, 0);
  const sortedImplied = board.map((r) => r.implied_value_usd).sort((a, b) => a - b);
  const mid = Math.floor(sortedImplied.length / 2);
  const medianImplied = sortedImplied.length % 2 === 1 ? sortedImplied[mid]! : Math.round((sortedImplied[mid - 1]! + sortedImplied[mid]!) / 2);
  const boardBySlug = new Map(board.map((r) => [r.slug, r]));
  const ledger: LedgerRow[] = snapshot.protocols
    .slice()
    .sort((a, b) => b.tvl_usd - a.tvl_usd)
    .map((p) => {
      const row = boardBySlug.get(p.slug);
      if (row) {
        return {
          slug: p.slug,
          name: p.name,
          category: p.category,
          tvl_usd: p.tvl_usd,
          status: row.watchlist ? ('ranked-watchlist' as const) : ('ranked-early' as const),
          reason: null,
          rank: row.rank,
        };
      }
      if (!isPreToken(p)) {
        return { slug: p.slug, name: p.name, category: p.category, tvl_usd: p.tvl_usd, status: 'live-token' as const, reason: 'token already trades', rank: null };
      }
      return { slug: p.slug, name: p.name, category: p.category, tvl_usd: p.tvl_usd, status: 'set-aside' as const, reason: exclusionReason(p), rank: null };
    });
  const checksum = fnv1a(JSON.stringify(board));
  // Fitted launch coefficients, in feature order.
  const launchTerms: { name: string; coef: number }[] = [];
  {
    const names = ['intercept', ...launch.terms];
    launch.coef.forEach((c, i) => launchTerms.push({ name: names[i] ?? `term${i}`, coef: round4(c) }));
  }
  const oddsTerms: { name: string; coef: number }[] = odds.model.groups.map((g, i) => ({
    name: g,
    coef: round4(odds.model.coef[i] ?? 0),
  }));
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    farm: FARM,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: board.filter((r) => !r.watchlist).length,
    live_size: live.length,
    total_implied_usd: total,
    total_launch_usd: totalLaunch,
    median_implied_usd: medianImplied,
    funnel: { snapshot: snapshot.protocols.length, pre_token: preToken, board: board.length, excluded: preToken - board.length, live: snapshot.protocols.length - preToken },
    excluded_reasons: [...reasons.entries()].sort((a, b) => b[1] - a[1]).map(([reason, count]) => ({ reason, count })),
    comps,
    global_comp_median: globalMedian,
    value_ladder: launch.ladder,
    odds_ladder: odds.ladder,
    value_miss: launch.miss,
    odds_valid: odds.valid,
    launch_fit: { intercept: round4(launch.coef[0] ?? 0), size_slope: round4(launch.coef[1] ?? 0), terms: launchTerms },
    odds_fit: { intercept: round4(odds.model.intercept), terms: oddsTerms, means: odds.model.means.map(round4), sds: odds.model.sds.map(round4) },
    odds_by_age: odds.byAge,
    checksum,
    rows: board.map(radarRow),
    live,
    ledger,
  };
  return { board, radar };
}

export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not JSON object');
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
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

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

export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

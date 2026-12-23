import { SEVERITIES, type Severity, severityRank } from './severity.js';

/**
 * Reward matrix (FR-14): for every asset tier and severity a minimum and maximum reward.
 * Amounts are integers in tiyn (1 ₸ = 100 tiyn), never floating point.
 *
 * Tier 1 is the most critical group of assets (e.g. citizen data, payments), tier 3 the
 * least. The tier also feeds the asset criticality factor of the scoring model (FR-13).
 */
export const TIERS = [1, 2, 3] as const;
export type Tier = (typeof TIERS)[number];

export function isTier(value: unknown): value is Tier {
  return (TIERS as readonly unknown[]).includes(value);
}

export interface RewardCell {
  tier: Tier;
  severity: Severity;
  minTiyn: number;
  maxTiyn: number;
}

export interface RewardRange {
  minTiyn: number;
  maxTiyn: number;
}

export type RewardIssueCode =
  | 'invalid_amount'
  | 'min_greater_than_max'
  | 'duplicate_cell'
  | 'missing_severity'
  | 'lower_than_previous_severity'
  | 'higher_than_higher_tier';

export interface RewardIssue {
  path: string;
  code: RewardIssueCode;
}

/** 10 billion ₸: far above any real bounty, and far below Number.MAX_SAFE_INTEGER. */
export const MAX_REWARD_TIYN = 1_000_000_000_000;

const key = (tier: Tier, severity: Severity) => `${tier}.${severity}`;

/**
 * Checks that the matrix is complete and consistent:
 * 1. every amount is a whole number of tiyn, 0 or more, and min ≤ max;
 * 2. no cell appears twice, and a tier that is used has all five severities;
 * 3. within a tier, a higher severity never pays less (min and max both go up or stay);
 * 4. for the same severity, a more critical tier never pays less than a less critical one.
 * Rules 3 and 4 make sure a worse vulnerability in a more important system is never worth less.
 */
export function validateRewardMatrix(
  cells: readonly RewardCell[],
): RewardIssue[] {
  const issues: RewardIssue[] = [];
  const byKey = new Map<string, RewardCell>();

  cells.forEach((cell, index) => {
    const path = `rewards[${index}]`;
    const amounts = [cell.minTiyn, cell.maxTiyn];
    if (
      amounts.some(
        (a) => !Number.isSafeInteger(a) || a < 0 || a > MAX_REWARD_TIYN,
      )
    ) {
      issues.push({ path, code: 'invalid_amount' });
    } else if (cell.minTiyn > cell.maxTiyn) {
      issues.push({ path, code: 'min_greater_than_max' });
    }
    const k = key(cell.tier, cell.severity);
    if (byKey.has(k)) issues.push({ path, code: 'duplicate_cell' });
    else byKey.set(k, cell);
  });

  const tiersUsed = TIERS.filter((t) => cells.some((c) => c.tier === t));
  for (const tier of tiersUsed) {
    let previous: RewardCell | undefined;
    for (const severity of SEVERITIES) {
      const cell = byKey.get(key(tier, severity));
      if (!cell) {
        issues.push({
          path: `rewards.${key(tier, severity)}`,
          code: 'missing_severity',
        });
        continue;
      }
      if (
        previous &&
        (cell.minTiyn < previous.minTiyn || cell.maxTiyn < previous.maxTiyn)
      ) {
        issues.push({
          path: `rewards.${key(tier, severity)}`,
          code: 'lower_than_previous_severity',
        });
      }
      previous = cell;
    }
  }

  for (const severity of SEVERITIES) {
    for (let i = 1; i < tiersUsed.length; i++) {
      const higher = byKey.get(key(tiersUsed[i - 1], severity));
      const lower = byKey.get(key(tiersUsed[i], severity));
      if (
        higher &&
        lower &&
        (lower.minTiyn > higher.minTiyn || lower.maxTiyn > higher.maxTiyn)
      ) {
        issues.push({
          path: `rewards.${key(tiersUsed[i], severity)}`,
          code: 'higher_than_higher_tier',
        });
      }
    }
  }
  return issues;
}

/** The range that applies to a finding, or null if the tier has no rewards (no bounty). */
export function rewardRange(
  cells: readonly RewardCell[],
  tier: Tier,
  severity: Severity,
): RewardRange | null {
  const cell = cells.find((c) => c.tier === tier && c.severity === severity);
  return cell ? { minTiyn: cell.minTiyn, maxTiyn: cell.maxTiyn } : null;
}

/** Lowest and highest reward of the whole program, for the catalog card (FR-05 AC1). */
export function overallRange(cells: readonly RewardCell[]): RewardRange | null {
  if (cells.length === 0) return null;
  return {
    minTiyn: Math.min(...cells.map((c) => c.minTiyn)),
    maxTiyn: Math.max(...cells.map((c) => c.maxTiyn)),
  };
}

/** Cells sorted by tier, then severity: the order used for display and for hashing. */
export function sortRewards(cells: readonly RewardCell[]): RewardCell[] {
  return [...cells].sort(
    (a, b) =>
      a.tier - b.tier || severityRank(a.severity) - severityRank(b.severity),
  );
}

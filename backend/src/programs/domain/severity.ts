/**
 * Severity levels of the reward matrix (FR-14) and their CVSS score bands.
 * Five levels with "Exceptional" for CVSS 9.5–10.0, as used by Intigriti
 * (see docs/research/t16-programs-safe-harbor.md, section 2.1).
 * The string values are stored in the database, so never rename them.
 */
export const SEVERITIES = [
  'low',
  'medium',
  'high',
  'critical',
  'exceptional',
] as const;
export type Severity = (typeof SEVERITIES)[number];

/** Lowest CVSS score of each level (inclusive). The upper bound is the next level's minimum. */
export const CVSS_MIN: Record<Severity, number> = {
  low: 0.1,
  medium: 4.0,
  high: 7.0,
  critical: 9.0,
  exceptional: 9.5,
};

export function isSeverity(value: unknown): value is Severity {
  return (
    typeof value === 'string' &&
    (SEVERITIES as readonly string[]).includes(value)
  );
}

/** Position in SEVERITIES: low = 0 … exceptional = 4. */
export function severityRank(severity: Severity): number {
  return SEVERITIES.indexOf(severity);
}

/**
 * Severity for a CVSS base score (0.0–10.0, one decimal). Returns null for 0.0 ("none"),
 * which gets no reward. Throws for a score outside 0–10.
 */
export function severityFromCvss(score: number): Severity | null {
  if (!Number.isFinite(score) || score < 0 || score > 10)
    throw new RangeError(`CVSS score must be between 0 and 10, got ${score}`);
  const rounded = Math.round(score * 10) / 10;
  if (rounded === 0) return null;
  for (let i = SEVERITIES.length - 1; i >= 0; i--) {
    if (rounded >= CVSS_MIN[SEVERITIES[i]]) return SEVERITIES[i];
  }
  return 'low';
}

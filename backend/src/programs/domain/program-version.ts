import { createHash } from 'node:crypto';
import { canonicalJson } from '../../audit/domain/audit-chain.js';
import {
  type LocalizedText,
  LOCALES,
  validateLocalizedText,
} from './locales.js';
import {
  type RewardCell,
  sortRewards,
  validateRewardMatrix,
} from './reward-matrix.js';
import {
  type ScopeAsset,
  normalizeIdentifier,
  validateAssets,
} from './scope.js';
import {
  ALWAYS_FORBIDDEN,
  type TestMethod,
  TEST_METHODS,
} from './test-methods.js';

/**
 * Everything a researcher reads and agrees to when accepting the Safe Harbor terms of one
 * program version (FR-05, FR-06, FR-14, ADR 0005). A published version is never changed:
 * every change is a new version with a new hash.
 */
export interface ProgramVersionContent {
  title: LocalizedText;
  summary: LocalizedText;
  /** Rules of engagement: what to test and how, what to report, what to expect. */
  rules: LocalizedText;
  /** The legal authorisation and its conditions (disclose.io / CISA structure). */
  safeHarbor: LocalizedText;
  allowedMethods: TestMethod[];
  forbiddenMethods: TestMethod[];
  startsAt: Date;
  endsAt: Date | null;
  assets: ScopeAsset[];
  rewards: RewardCell[];
}

export const TEXT_LIMITS = {
  title: 200,
  summary: 1_000,
  rules: 50_000,
  safeHarbor: 50_000,
} as const;

export interface VersionIssue {
  path: string;
  code: string;
}

/**
 * Business rules for publishing a version. The request shape (types, lengths of arrays) is
 * checked by the zod schema at the API; this checks what only the domain knows.
 */
export function validateProgramVersion(
  content: ProgramVersionContent,
): VersionIssue[] {
  const issues: VersionIssue[] = [];

  for (const field of ['title', 'summary', 'rules', 'safeHarbor'] as const) {
    issues.push(
      ...validateLocalizedText(content[field], field, TEXT_LIMITS[field]),
    );
  }

  const allowed = new Set(content.allowedMethods);
  content.forbiddenMethods.forEach((method, index) => {
    if (allowed.has(method))
      issues.push({ path: `forbiddenMethods[${index}]`, code: 'also_allowed' });
  });
  content.allowedMethods.forEach((method, index) => {
    if (ALWAYS_FORBIDDEN.includes(method))
      issues.push({
        path: `allowedMethods[${index}]`,
        code: 'always_forbidden',
      });
  });

  if (
    content.endsAt &&
    content.endsAt.getTime() <= content.startsAt.getTime()
  ) {
    issues.push({ path: 'endsAt', code: 'not_after_start' });
  }

  issues.push(...validateAssets(content.assets));
  if (!content.assets.some((a) => a.inScope)) {
    issues.push({ path: 'assets', code: 'no_asset_in_scope' });
  }

  issues.push(...validateRewardMatrix(content.rewards));
  content.assets.forEach((asset, index) => {
    if (!asset.inScope && asset.tier !== null) {
      issues.push({
        path: `assets[${index}].tier`,
        code: 'tier_on_out_of_scope',
      });
    }
    if (
      asset.inScope &&
      asset.tier !== null &&
      !content.rewards.some((r) => r.tier === asset.tier)
    ) {
      issues.push({
        path: `assets[${index}].tier`,
        code: 'tier_without_rewards',
      });
    }
  });

  return issues;
}

/** Code-point order, the same on every machine (localeCompare depends on the locale). */
function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function sortedText(text: LocalizedText): Record<string, string> {
  const out: Record<string, string> = {};
  for (const locale of LOCALES) {
    const value = text[locale];
    if (value !== undefined) out[locale] = value;
  }
  return out;
}

function sortedMethods(methods: readonly TestMethod[]): TestMethod[] {
  return TEST_METHODS.filter((m) => methods.includes(m));
}

/**
 * SHA-256 of the canonical JSON of a version (FR-06 AC1). It binds the program id and the
 * version number as well, so an acceptance of one version can never be replayed for another
 * one, even with the same text.
 *
 * Lists are sorted first (assets by type and identifier, rewards by tier and severity,
 * methods by their order in TEST_METHODS), so the hash doesn't depend on the order the rows
 * come back from the database. Display order is stored separately.
 *
 * `schema` versions the hash format itself. If fields are added, bump it, so old hashes stay
 * reproducible from old rows.
 */
export function programVersionHash(
  programId: string,
  versionNo: number,
  content: ProgramVersionContent,
): string {
  const assets = [...content.assets]
    .map((a) => ({
      type: a.type,
      identifier: normalizeIdentifier(a.type, a.identifier),
      inScope: a.inScope,
      tier: a.tier,
      maxSeverity: a.maxSeverity,
    }))
    .sort(
      (a, b) => compare(a.type, b.type) || compare(a.identifier, b.identifier),
    );
  const payload = canonicalJson({
    schema: 1,
    programId,
    versionNo,
    title: sortedText(content.title),
    summary: sortedText(content.summary),
    rules: sortedText(content.rules),
    safeHarbor: sortedText(content.safeHarbor),
    allowedMethods: sortedMethods(content.allowedMethods),
    forbiddenMethods: sortedMethods(content.forbiddenMethods),
    startsAt: content.startsAt.toISOString(),
    endsAt: content.endsAt ? content.endsAt.toISOString() : null,
    assets,
    rewards: sortRewards(content.rewards).map((r) => ({
      tier: r.tier,
      severity: r.severity,
      minTiyn: r.minTiyn,
      maxTiyn: r.maxTiyn,
    })),
  });
  return createHash('sha256').update(payload, 'utf8').digest('hex');
}

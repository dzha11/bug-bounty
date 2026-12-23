import type { ProgramVersionContent } from './program-version.js';
import type { RewardCell, Tier } from './reward-matrix.js';
import { SEVERITIES } from './severity.js';

/** Demo reward ceilings for tier 1 in tenge (research note, section 5). */
const TIER1_MAX_KZT = [50_000, 150_000, 500_000, 1_500_000, 3_000_000];

/** A complete, valid matrix: tier 2 pays half and tier 3 a quarter of tier 1. */
export function demoRewards(tiers: readonly Tier[] = [1, 2, 3]): RewardCell[] {
  return tiers.flatMap((tier) =>
    SEVERITIES.map((severity, i) => {
      const maxTiyn = (TIER1_MAX_KZT[i] * 100) / 2 ** (tier - 1);
      return { tier, severity, minTiyn: maxTiyn / 5, maxTiyn };
    }),
  );
}

export function demoVersion(
  overrides: Partial<ProgramVersionContent> = {},
): ProgramVersionContent {
  return {
    title: { en: 'eGov portal', ru: 'Портал eGov', kk: 'eGov порталы' },
    summary: { en: 'Citizen services portal.' },
    rules: { en: 'Test only the listed assets. Use your own test accounts.' },
    safeHarbor: { en: 'We authorise good-faith testing of the listed assets.' },
    allowedMethods: ['manual_testing', 'automated_scanning'],
    forbiddenMethods: ['brute_force'],
    startsAt: new Date('2027-01-01T00:00:00Z'),
    endsAt: new Date('2027-12-31T00:00:00Z'),
    assets: [
      {
        type: 'wildcard',
        identifier: '*.egov.test',
        inScope: true,
        tier: 2,
        maxSeverity: null,
      },
      {
        type: 'web',
        identifier: 'https://portal.egov.test',
        inScope: true,
        tier: 1,
        maxSeverity: null,
      },
      {
        type: 'web',
        identifier: 'https://admin.egov.test',
        inScope: false,
        tier: null,
        maxSeverity: null,
      },
    ],
    rewards: demoRewards([1, 2]),
    ...overrides,
  };
}

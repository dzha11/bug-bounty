import * as fc from 'fast-check';
import { demoRewards, demoVersion } from './fixtures.js';
import {
  programVersionHash,
  validateProgramVersion,
} from './program-version.js';

const PROGRAM = '7d1f1c2e-0000-4000-8000-000000000001';

describe('program version rules', () => {
  it('accepts the demo version', () => {
    expect(validateProgramVersion(demoVersion())).toEqual([]);
  });

  it('requires English in every text', () => {
    const issues = validateProgramVersion(
      demoVersion({ safeHarbor: { ru: 'Только русский' } as never }),
    );
    expect(issues).toContainEqual({ path: 'safeHarbor.en', code: 'required' });
  });

  it('refuses to allow what is always forbidden, or allow and forbid the same method', () => {
    const issues = validateProgramVersion(
      demoVersion({
        allowedMethods: ['manual_testing', 'denial_of_service'],
        forbiddenMethods: ['manual_testing'],
      }),
    );
    expect(issues).toEqual([
      { path: 'forbiddenMethods[0]', code: 'also_allowed' },
      { path: 'allowedMethods[1]', code: 'always_forbidden' },
    ]);
  });

  it('requires the end after the start', () => {
    const startsAt = new Date('2027-01-01Z');
    expect(
      validateProgramVersion(demoVersion({ startsAt, endsAt: startsAt })),
    ).toEqual([{ path: 'endsAt', code: 'not_after_start' }]);
    expect(validateProgramVersion(demoVersion({ endsAt: null }))).toEqual([]);
  });

  it('requires at least one asset in scope', () => {
    const assets = demoVersion().assets.filter((a) => !a.inScope);
    expect(validateProgramVersion(demoVersion({ assets }))).toContainEqual({
      path: 'assets',
      code: 'no_asset_in_scope',
    });
  });

  it('requires rewards for every tier that is used, and no tier on excluded assets', () => {
    const [wildcard, portal, admin] = demoVersion().assets;
    const issues = validateProgramVersion(
      demoVersion({
        assets: [{ ...wildcard, tier: 3 }, portal, { ...admin, tier: 1 }],
        rewards: demoRewards([1, 2]),
      }),
    );
    expect(issues).toEqual([
      { path: 'assets[0].tier', code: 'tier_without_rewards' },
      { path: 'assets[2].tier', code: 'tier_on_out_of_scope' },
    ]);
  });

  it('allows an in-scope asset without a tier (in scope, no bounty)', () => {
    const [wildcard, portal] = demoVersion().assets;
    expect(
      validateProgramVersion(
        demoVersion({ assets: [{ ...wildcard, tier: null }, portal] }),
      ),
    ).toEqual([]);
  });

  it('passes on asset and reward problems', () => {
    const issues = validateProgramVersion(
      demoVersion({
        assets: [
          {
            type: 'web',
            identifier: 'nope',
            inScope: true,
            tier: null,
            maxSeverity: null,
          },
        ],
        rewards: demoRewards([1]).slice(1),
      }),
    );
    expect(issues).toEqual([
      { path: 'assets[0]', code: 'invalid_identifier' },
      { path: 'rewards.1.low', code: 'missing_severity' },
    ]);
  });
});

describe('program version hash (FR-06 AC1)', () => {
  const base = demoVersion();
  const hash = programVersionHash(PROGRAM, 1, base);

  it('is a SHA-256 hex digest and the same for the same content', () => {
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(programVersionHash(PROGRAM, 1, demoVersion())).toBe(hash);
  });

  it('binds the program and the version number', () => {
    expect(programVersionHash(PROGRAM, 2, base)).not.toBe(hash);
    expect(programVersionHash(PROGRAM.replace(/1$/, '2'), 1, base)).not.toBe(
      hash,
    );
  });

  it('does not depend on the order of assets, rewards, methods or languages', () => {
    const reordered = demoVersion({
      title: { kk: 'eGov порталы', en: 'eGov portal', ru: 'Портал eGov' },
      assets: [...base.assets].reverse(),
      rewards: [...base.rewards].reverse(),
      allowedMethods: [...base.allowedMethods].reverse(),
    });
    expect(programVersionHash(PROGRAM, 1, reordered)).toBe(hash);
  });

  it('treats equal identifiers as equal (case, trailing slash)', () => {
    const assets = base.assets.map((a) =>
      a.type === 'web'
        ? { ...a, identifier: `${a.identifier.toUpperCase()}/` }
        : a,
    );
    expect(programVersionHash(PROGRAM, 1, demoVersion({ assets }))).toBe(hash);
  });

  it('changes when a translation changes: a translation is part of the legal text', () => {
    const kk = demoVersion({
      safeHarbor: { ...base.safeHarbor, kk: 'Рұқсат етеміз.' },
    });
    expect(programVersionHash(PROGRAM, 1, kk)).not.toBe(hash);
  });

  it('changes when any part of the content changes', () => {
    const changes: Array<(n: number) => Parameters<typeof demoVersion>[0]> = [
      (n) => ({ rules: { en: `${base.rules.en} ${n}` } }),
      (n) => ({ title: { ...base.title, ru: `Портал ${n}` } }),
      (n) => ({ startsAt: new Date(base.startsAt.getTime() + n * 1000) }),
      (n) => ({ endsAt: new Date(base.endsAt!.getTime() + n * 1000) }),
      (n) => ({
        rewards: base.rewards.map((r, i) =>
          i === 0 ? { ...r, maxTiyn: r.maxTiyn + n } : r,
        ),
      }),
      (n) => ({
        assets: [
          ...base.assets,
          {
            type: 'android',
            identifier: `kz.egov.app${n}`,
            inScope: true,
            tier: 1,
            maxSeverity: null,
          },
        ],
      }),
      () => ({
        assets: base.assets.map((a, i) =>
          i === 2 ? { ...a, inScope: true, tier: 1 } : a,
        ),
      }),
      () => ({ forbiddenMethods: [] }),
      () => ({
        assets: base.assets.map((a, i) =>
          i === 0 ? { ...a, maxSeverity: 'high' as const } : a,
        ),
      }),
    ];
    fc.assert(
      fc.property(
        fc.constantFrom(...changes),
        fc.integer({ min: 1, max: 1_000_000 }),
        (change, n) => {
          return (
            programVersionHash(PROGRAM, 1, demoVersion(change(n))) !== hash
          );
        },
      ),
    );
  });
});

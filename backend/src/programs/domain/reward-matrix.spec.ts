import * as fc from 'fast-check';
import { demoRewards } from './fixtures.js';
import {
  overallRange,
  type RewardCell,
  rewardRange,
  sortRewards,
  validateRewardMatrix,
} from './reward-matrix.js';

const set = (
  cells: RewardCell[],
  tier: number,
  severity: string,
  change: Partial<RewardCell>,
) =>
  cells.map((c) =>
    c.tier === tier && c.severity === severity ? { ...c, ...change } : c,
  );

describe('reward matrix (FR-14)', () => {
  it('accepts the demo matrix', () => {
    expect(validateRewardMatrix(demoRewards())).toEqual([]);
  });

  it('accepts an empty matrix (a program without bounties)', () => {
    expect(validateRewardMatrix([])).toEqual([]);
  });

  it('rejects amounts that are not whole tiyn, negative or absurd', () => {
    for (const minTiyn of [-1, 1.5, Number.NaN, 1e13]) {
      const cells = set(demoRewards([1]), 1, 'low', { minTiyn });
      expect(validateRewardMatrix(cells)).toContainEqual({
        path: 'rewards[0]',
        code: 'invalid_amount',
      });
    }
  });

  it('rejects min above max', () => {
    const cells = set(demoRewards([1]), 1, 'medium', { minTiyn: 20_000_000 });
    expect(validateRewardMatrix(cells)).toContainEqual({
      path: 'rewards[1]',
      code: 'min_greater_than_max',
    });
  });

  it('rejects a duplicate cell and a tier without all five severities', () => {
    const cells = demoRewards([1]);
    expect(validateRewardMatrix([...cells, cells[0]])).toContainEqual({
      path: 'rewards[5]',
      code: 'duplicate_cell',
    });
    expect(
      validateRewardMatrix(cells.filter((c) => c.severity !== 'high')),
    ).toEqual([{ path: 'rewards.1.high', code: 'missing_severity' }]);
  });

  it('rejects a higher severity paying less than a lower one', () => {
    const cells = set(demoRewards([1]), 1, 'critical', {
      minTiyn: 1,
      maxTiyn: 2,
    });
    expect(validateRewardMatrix(cells)).toEqual([
      { path: 'rewards.1.critical', code: 'lower_than_previous_severity' },
    ]);
  });

  it('rejects a less critical tier paying more than a more critical one', () => {
    const cells = set(demoRewards([1, 3]), 3, 'exceptional', {
      maxTiyn: 400_000_000,
    });
    expect(validateRewardMatrix(cells)).toEqual([
      { path: 'rewards.3.exceptional', code: 'higher_than_higher_tier' },
    ]);
  });

  it('finds the range for a tier and severity, and the overall range', () => {
    const cells = demoRewards([1, 2]);
    expect(rewardRange(cells, 1, 'high')).toEqual({
      minTiyn: 10_000_000,
      maxTiyn: 50_000_000,
    });
    expect(rewardRange(cells, 3, 'high')).toBeNull();
    expect(overallRange(cells)).toEqual({
      minTiyn: 500_000,
      maxTiyn: 300_000_000,
    });
    expect(overallRange([])).toBeNull();
  });

  it('stays valid when every amount is scaled by the same factor', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1000 }), (factor) => {
        const scaled = demoRewards().map((c) => ({
          ...c,
          minTiyn: c.minTiyn * factor,
          maxTiyn: c.maxTiyn * factor,
        }));
        return validateRewardMatrix(scaled).length === 0;
      }),
    );
  });

  it('does not depend on the order of the cells', () => {
    fc.assert(
      fc.property(
        fc.shuffledSubarray(demoRewards(), { minLength: 15, maxLength: 15 }),
        (shuffled) => {
          expect(validateRewardMatrix(shuffled)).toEqual([]);
          expect(sortRewards(shuffled)).toEqual(demoRewards());
        },
      ),
    );
  });
});

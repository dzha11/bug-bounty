import * as fc from 'fast-check';
import { SEVERITIES, severityFromCvss, severityRank } from './severity.js';

describe('severity from CVSS', () => {
  it.each([
    [0, null],
    [0.1, 'low'],
    [3.9, 'low'],
    [4.0, 'medium'],
    [6.9, 'medium'],
    [7.0, 'high'],
    [8.9, 'high'],
    [9.0, 'critical'],
    [9.4, 'critical'],
    [9.5, 'exceptional'],
    [10, 'exceptional'],
  ])('%s → %s', (score, expected) => {
    expect(severityFromCvss(score)).toBe(expected);
  });

  it('rejects scores outside 0–10', () => {
    expect(() => severityFromCvss(-0.1)).toThrow(RangeError);
    expect(() => severityFromCvss(10.1)).toThrow(RangeError);
    expect(() => severityFromCvss(Number.NaN)).toThrow(RangeError);
  });

  it('never gives a lower severity for a higher score', () => {
    const score = fc.integer({ min: 1, max: 100 }).map((n) => n / 10);
    fc.assert(
      fc.property(score, score, (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        return (
          severityRank(severityFromCvss(lo)!) <=
          severityRank(severityFromCvss(hi)!)
        );
      }),
    );
  });

  it('keeps the five levels in order', () => {
    expect(SEVERITIES).toEqual([
      'low',
      'medium',
      'high',
      'critical',
      'exceptional',
    ]);
  });
});

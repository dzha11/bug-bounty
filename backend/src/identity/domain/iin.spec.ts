import { iinCheckDigit, isValidIin, maskIin } from './iin.js';

describe('IIN validation (FR-01 AC1)', () => {
  it.each(['990101300122', '020515501232', '851231405677', '000229600014'])(
    'accepts a valid IIN %s',
    (iin) => {
      expect(isValidIin(iin)).toBe(true);
    },
  );

  it('uses the second weight set when the first sum gives 10', () => {
    expect(iinCheckDigit('99010130040')).toBe(9);
    expect(isValidIin('990101300409')).toBe(true);
  });

  it('rejects numbers whose check digit can never be valid', () => {
    expect(iinCheckDigit('99010130046')).toBeNull();
    for (let d = 0; d <= 9; d++)
      expect(isValidIin(`99010130046${d}`)).toBe(false);
  });

  it('rejects a wrong check digit', () => {
    expect(isValidIin('990101300123')).toBe(false);
  });

  it.each([
    ['too short', '99010130012'],
    ['too long', '9901013001222'],
    ['letters', '99010130012a'],
    ['month 13', '991301300122'],
    ['day 00', '990100300122'],
    ['century digit 0', '990101000122'],
    ['century digit 7', '990101700122'],
  ])('rejects %s', (_case, iin) => {
    expect(isValidIin(iin)).toBe(false);
  });

  it('masks all but the first 4 and last 2 digits (NFR-13)', () => {
    expect(maskIin('990101300122')).toBe('9901******22');
    expect(maskIin(null)).toBeNull();
  });
});

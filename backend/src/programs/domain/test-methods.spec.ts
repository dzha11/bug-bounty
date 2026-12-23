import {
  ALWAYS_FORBIDDEN,
  effectiveForbidden,
  isTestMethod,
} from './test-methods.js';

describe('test methods', () => {
  it('always forbids DoS, social engineering, physical tests, keeping data and early disclosure', () => {
    expect([...ALWAYS_FORBIDDEN].sort()).toEqual([
      'data_exfiltration',
      'denial_of_service',
      'physical_access',
      'public_disclosure_before_fix',
      'social_engineering',
    ]);
  });

  it('adds the program’s own forbidden methods without duplicates', () => {
    expect(effectiveForbidden(['brute_force', 'denial_of_service'])).toEqual([
      'denial_of_service',
      'social_engineering',
      'physical_access',
      'data_exfiltration',
      'brute_force',
      'public_disclosure_before_fix',
    ]);
  });

  it('recognises method codes', () => {
    expect(isTestMethod('manual_testing')).toBe(true);
    expect(isTestMethod('sql_injection')).toBe(false);
  });
});

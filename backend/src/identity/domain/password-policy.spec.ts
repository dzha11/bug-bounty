import { checkPasswordShape } from './password-policy.js';

describe('password policy (FR-01 AC4)', () => {
  it('needs at least 12 characters', () => {
    expect(checkPasswordShape('short-pass1')).toBe('too_short');
    expect(checkPasswordShape('long enough pass')).toBeNull();
  });

  it('counts characters, not bytes (Cyrillic, Kazakh)', () => {
    expect(checkPasswordShape('қазақстан123')).toBeNull(); // 12 characters, more bytes
  });

  it('limits the length to 128 characters', () => {
    expect(checkPasswordShape('a'.repeat(129))).toBe('too_long');
  });

  it('rejects a password that contains the e-mail name', () => {
    expect(checkPasswordShape('my-yessen-password', 'Yessen@example.kz')).toBe(
      'contains_email',
    );
  });

  it('does not force character classes (NIST SP 800-63B)', () => {
    expect(checkPasswordShape('correct horse battery staple')).toBeNull();
  });
});

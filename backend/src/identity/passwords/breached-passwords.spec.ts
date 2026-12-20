import { LocalBreachedPasswordChecker } from './breached-passwords.js';

describe('LocalBreachedPasswordChecker (FR-01 AC4)', () => {
  const checker = new LocalBreachedPasswordChecker();

  it.each(['1qaz2wsx3edc', 'qwerty123456', 'QWERTY123456'])(
    'flags the common password %s',
    async (p) => {
      expect(await checker.isBreached(p)).toBe(true);
    },
  );

  it('accepts an uncommon password', async () => {
    expect(await checker.isBreached('Steppe-Eagle-Over-Turkestan-42')).toBe(
      false,
    );
  });
});

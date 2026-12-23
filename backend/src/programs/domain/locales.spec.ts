import { pickLocale, resolveText, validateLocalizedText } from './locales.js';

describe('program text languages', () => {
  const text = { en: 'Portal', ru: 'Портал' };

  it('serves the requested language when it exists', () => {
    expect(resolveText(text, 'ru')).toEqual({
      value: 'Портал',
      locale: 'ru',
      fallback: false,
    });
  });

  it('falls back to English and says so when a translation is missing or blank', () => {
    expect(resolveText(text, 'kk')).toEqual({
      value: 'Portal',
      locale: 'en',
      fallback: true,
    });
    expect(resolveText({ en: 'Portal', kk: '  ' }, 'kk').fallback).toBe(true);
    expect(resolveText(text, 'en').fallback).toBe(false);
  });

  it('prefers ?lang= over Accept-Language, and English over nothing', () => {
    expect(pickLocale('kk', 'ru-RU,ru;q=0.9')).toBe('kk');
    expect(pickLocale(null, 'ru-RU,ru;q=0.9,en;q=0.8')).toBe('ru');
    expect(pickLocale(undefined, 'de-DE,kk;q=0.5,ru;q=0.7')).toBe('ru');
    expect(pickLocale('xx', 'fr, de')).toBe('en');
    expect(pickLocale(null, 'kk;q=0, ru;q=bad')).toBe('en');
    expect(pickLocale(null, null)).toBe('en');
  });

  it('requires English and non-empty translations, and rejects unknown languages', () => {
    expect(validateLocalizedText({ en: 'A', kk: 'Ә' }, 'title', 10)).toEqual(
      [],
    );
    expect(validateLocalizedText({ ru: 'Б' }, 'title', 10)).toEqual([
      { path: 'title.en', code: 'required' },
    ]);
    expect(validateLocalizedText({ en: ' ', ru: '' }, 'title', 10)).toEqual([
      { path: 'title.en', code: 'required' },
      { path: 'title.ru', code: 'required' },
    ]);
    expect(
      validateLocalizedText({ en: 'x'.repeat(11), de: 'D' }, 'title', 10),
    ).toEqual([
      { path: 'title.en', code: 'too_long' },
      { path: 'title.de', code: 'unknown_locale' },
    ]);
  });
});

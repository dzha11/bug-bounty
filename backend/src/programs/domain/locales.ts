/**
 * Languages of program texts (title, rules, Safe Harbor terms). English is the default system
 * language: it is required in every text and used when a translation is missing.
 * The frontend uses the same list and default (frontend/src/lib/i18n).
 */
export const LOCALES = ['en', 'ru', 'kk'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

/** A text in several languages. Stored as jsonb. */
export type LocalizedText = { en: string } & Partial<Record<Locale, string>>;

export function isLocale(value: unknown): value is Locale {
  return (
    typeof value === 'string' && (LOCALES as readonly string[]).includes(value)
  );
}

export interface ResolvedText {
  value: string;
  /** The language actually served. */
  locale: Locale;
  /** true when the requested language is missing and English was served instead. */
  fallback: boolean;
}

export function resolveText(
  text: LocalizedText,
  requested: Locale,
): ResolvedText {
  const value = text[requested];
  if (value !== undefined && value.trim() !== '')
    return { value, locale: requested, fallback: false };
  return {
    value: text.en,
    locale: DEFAULT_LOCALE,
    fallback: requested !== DEFAULT_LOCALE,
  };
}

/**
 * Chooses the response language: an explicit `?lang=` wins, then the first supported language
 * in the Accept-Language header (by its q weight), then English.
 */
export function pickLocale(
  query: string | null | undefined,
  acceptLanguage: string | null | undefined,
): Locale {
  if (isLocale(query)) return query;
  if (acceptLanguage) {
    const ranked = acceptLanguage
      .split(',')
      .map((part, index) => {
        const [tag, ...params] = part.trim().split(';');
        const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
        const weight = q ? Number(q.slice(2)) : 1;
        return {
          lang: tag.trim().toLowerCase().split('-')[0],
          weight: Number.isFinite(weight) ? weight : 0,
          index,
        };
      })
      .filter((entry) => entry.weight > 0)
      .sort((a, b) => b.weight - a.weight || a.index - b.index);
    const match = ranked.find((entry) => isLocale(entry.lang));
    if (match) return match.lang as Locale;
  }
  return DEFAULT_LOCALE;
}

export interface TextIssue {
  path: string;
  code: 'required' | 'too_long' | 'unknown_locale';
}

/** English is required. Other languages are optional, but if present they must be non-empty. */
export function validateLocalizedText(
  text: Record<string, unknown>,
  path: string,
  maxLength: number,
): TextIssue[] {
  const issues: TextIssue[] = [];
  for (const [key, value] of Object.entries(text)) {
    if (!isLocale(key)) {
      issues.push({ path: `${path}.${key}`, code: 'unknown_locale' });
      continue;
    }
    if (typeof value !== 'string' || value.trim() === '')
      issues.push({ path: `${path}.${key}`, code: 'required' });
    else if (value.length > maxLength)
      issues.push({ path: `${path}.${key}`, code: 'too_long' });
  }
  if (!(DEFAULT_LOCALE in text))
    issues.push({ path: `${path}.${DEFAULT_LOCALE}`, code: 'required' });
  return issues;
}

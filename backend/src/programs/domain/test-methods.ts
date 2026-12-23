/**
 * Testing methods a program allows or forbids (FR-05). Codes, not free text, so the UI shows
 * them in every language and report intake can check them later. Anything a code can't
 * express goes into the program's rules text.
 * The string values are stored in the database, so never rename them.
 */
export const TEST_METHODS = [
  'manual_testing',
  'automated_scanning',
  'authenticated_testing',
  'source_code_review',
  'denial_of_service',
  'social_engineering',
  'physical_access',
  'data_exfiltration',
  'brute_force',
  'public_disclosure_before_fix',
] as const;
export type TestMethod = (typeof TEST_METHODS)[number];

/**
 * Always forbidden, whatever the program says. These follow the rules of Kazakhstan's
 * white-hat practice and the CISA VDP template: only the authorised perimeter, no denial of
 * service, no social engineering or physical tests, no keeping personal data, and no
 * disclosure before the vulnerability is fixed.
 */
export const ALWAYS_FORBIDDEN: readonly TestMethod[] = [
  'denial_of_service',
  'social_engineering',
  'physical_access',
  'data_exfiltration',
  'public_disclosure_before_fix',
];

export function isTestMethod(value: unknown): value is TestMethod {
  return (
    typeof value === 'string' &&
    (TEST_METHODS as readonly string[]).includes(value)
  );
}

/** The forbidden list a researcher sees: the program's own list plus ALWAYS_FORBIDDEN. */
export function effectiveForbidden(
  forbidden: readonly TestMethod[],
): TestMethod[] {
  const all = new Set<TestMethod>([...ALWAYS_FORBIDDEN, ...forbidden]);
  return TEST_METHODS.filter((m) => all.has(m));
}

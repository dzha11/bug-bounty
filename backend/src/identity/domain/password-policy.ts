/** FR-01 AC4 and NIST SP 800-63B: length matters, composition rules don't. */
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export type PasswordProblem =
  'too_short' | 'too_long' | 'contains_email' | 'breached';

export const PASSWORD_PROBLEM_MESSAGES: Record<PasswordProblem, string> = {
  too_short: `Password must have at least ${PASSWORD_MIN_LENGTH} characters.`,
  too_long: `Password must have at most ${PASSWORD_MAX_LENGTH} characters.`,
  contains_email: 'Password must not contain your e-mail name.',
  breached:
    'This password appears in a list of breached passwords. Choose another one.',
};

/** Rules that don't need a lookup. Length is counted in Unicode code points. */
export function checkPasswordShape(
  password: string,
  email?: string,
): PasswordProblem | null {
  const length = [...password].length;
  if (length < PASSWORD_MIN_LENGTH) return 'too_short';
  if (length > PASSWORD_MAX_LENGTH) return 'too_long';
  const localPart = email?.split('@')[0]?.toLowerCase();
  if (
    localPart &&
    localPart.length >= 4 &&
    password.toLowerCase().includes(localPart)
  )
    return 'contains_email';
  return null;
}

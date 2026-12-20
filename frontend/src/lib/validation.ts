/**
 * Client-side checks that mirror the backend rules (backend/src/identity/domain and
 * auth.schemas.ts). They give instant feedback only: the API checks everything again.
 */

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

const WEIGHTS_1 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const WEIGHTS_2 = [3, 4, 5, 6, 7, 8, 9, 10, 11, 1, 2];

/** Kazakhstan IIN: 12 digits, YYMMDD, century/sex digit 1-6, check digit (mod 11). */
export function isValidIin(iin: string): boolean {
  if (!/^\d{12}$/.test(iin)) return false;
  const month = Number(iin.slice(2, 4));
  const day = Number(iin.slice(4, 6));
  const centuryAndSex = Number(iin[6]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  if (centuryAndSex < 1 || centuryAndSex > 6) return false;
  const digits = [...iin.slice(0, 11)].map(Number);
  const sum = (w: number[]) =>
    digits.reduce((acc, d, i) => acc + d * w[i], 0) % 11;
  let control = sum(WEIGHTS_1);
  if (control === 10) control = sum(WEIGHTS_2);
  return control !== 10 && control === Number(iin[11]);
}

/** +7 701 123 45 67 or 8 701 123 45 67 -> +77011234567, or null if it is not a KZ mobile. */
export function normalizePhone(phone: string): string | null {
  let v = phone.replace(/[\s()-]/g, "");
  if (v.startsWith("8") && v.length === 11) v = `+7${v.slice(1)}`;
  return /^\+77\d{9}$/.test(v) ? v : null;
}

export function isValidEmail(email: string): boolean {
  const v = email.trim();
  return v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

export type PasswordProblem = "short" | "long" | "email";

/** Length in Unicode code points, and no e-mail name inside (like the backend). */
export function checkPassword(
  password: string,
  email?: string,
): PasswordProblem | null {
  const length = [...password].length;
  if (length < PASSWORD_MIN_LENGTH) return "short";
  if (length > PASSWORD_MAX_LENGTH) return "long";
  const local = email?.trim().split("@")[0]?.toLowerCase();
  if (local && local.length >= 4 && password.toLowerCase().includes(local))
    return "email";
  return null;
}

export const isTotpCode = (v: string) => /^\d{6}$/.test(v);

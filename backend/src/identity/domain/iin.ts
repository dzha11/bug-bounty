/**
 * Kazakhstan Individual Identification Number (ЖСН / ИИН): 12 digits.
 * Digits 1-6: birth date YYMMDD. Digit 7: century and sex (1-6). Digits 8-11: serial.
 * Digit 12: check digit (FR-01 AC1).
 *
 * Check digit: sum of digit[i] * weight[i] for the first 11 digits, modulo 11, with the
 * weights 1..11. If the result is 10, repeat with the weights 3..11, 1, 2. If that is
 * also 10, the number is invalid (such numbers are never issued).
 */
const WEIGHTS_1 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const WEIGHTS_2 = [3, 4, 5, 6, 7, 8, 9, 10, 11, 1, 2];

export function iinCheckDigit(first11: string): number | null {
  if (!/^\d{11}$/.test(first11)) return null;
  const digits = [...first11].map(Number);
  const sum = (weights: number[]) =>
    digits.reduce((acc, d, i) => acc + d * weights[i], 0) % 11;
  let control = sum(WEIGHTS_1);
  if (control === 10) control = sum(WEIGHTS_2);
  return control === 10 ? null : control;
}

export function isValidIin(iin: string): boolean {
  if (!/^\d{12}$/.test(iin)) return false;
  const month = Number(iin.slice(2, 4));
  const day = Number(iin.slice(4, 6));
  const centuryAndSex = Number(iin[6]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  if (centuryAndSex < 1 || centuryAndSex > 6) return false;
  return iinCheckDigit(iin.slice(0, 11)) === Number(iin[11]);
}

/** NFR-13: show only the first 4 and last 2 digits, e.g. 9901******12. */
export function maskIin(iin: string | null): string | null {
  return iin ? `${iin.slice(0, 4)}******${iin.slice(10)}` : null;
}

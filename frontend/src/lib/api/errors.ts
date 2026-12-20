import type { Messages } from "@/lib/i18n/messages/en";
import { ApiError, NetworkError } from "./client";

/**
 * Turns an API error into a text in the user's language. The backend answers in
 * English, so its known messages are mapped to translations; anything else is shown
 * as the backend wrote it.
 */
export function errorText(err: unknown, t: Messages): string {
  if (err instanceof NetworkError) return t.common.networkError;
  if (!(err instanceof ApiError)) return t.common.unknownError;
  if (err.status === 429) return t.common.tooManyRequests;
  if (err.status === 423) return t.login.locked;

  const known: Record<string, string> = {
    "Invalid e-mail or password": t.login.invalidCredentials,
    "Invalid or expired code": t.login.invalidCode,
    "Confirm your e-mail address first. We sent you a link.":
      t.login.pendingVerification,
    "This account is blocked. Contact the platform operator.": t.login.blocked,
    "Your sign-in has expired, enter your password again": t.login.expired,
    "An account with this e-mail or IIN already exists": t.register.exists,
  };
  return known[err.message] ?? err.message;
}

/** Field errors from a 400 validation answer, translated where we know the rule. */
export function fieldErrorTexts(
  err: unknown,
  t: Messages,
): Record<string, string> {
  if (!(err instanceof ApiError) || err.status !== 400) return {};
  const fields = err.fieldErrors();
  const known: Record<string, string> = {
    "Password must have at least 12 characters.": t.validation.passwordShort,
    "Password must have at most 128 characters.": t.validation.passwordLong,
    "Password must not contain your e-mail name.": t.validation.passwordEmail,
    "This password appears in a list of breached passwords. Choose another one.":
      t.validation.passwordBreached,
    "IIN must have 12 digits and a valid check digit.": t.validation.iin,
    "Enter a valid e-mail address.": t.validation.email,
    "Enter a Kazakhstan mobile number, e.g. +7 701 123 45 67.":
      t.validation.phone,
    "Enter the 6-digit code from your authenticator app.": t.validation.totp,
  };
  for (const [k, v] of Object.entries(fields)) fields[k] = known[v] ?? v;
  return fields;
}

export function isPendingVerification(err: unknown): boolean {
  return (
    err instanceof ApiError &&
    err.status === 403 &&
    err.message.startsWith("Confirm your e-mail")
  );
}

export function isExpiredMfa(err: unknown): boolean {
  return (
    err instanceof ApiError &&
    err.status === 401 &&
    err.message.startsWith("Your sign-in has expired")
  );
}

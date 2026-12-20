"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert, AuthCard, Button, Field } from "@/components/ui";
import { authApi } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { errorText } from "@/lib/api/errors";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { isValidEmail } from "@/lib/validation";

/**
 * Opened from the link in the confirmation e-mail: /verify-email?token=...
 * The token is sent only when the user presses the button, so a mail scanner that
 * opens the link doesn't use it up, and React's double effects in dev can't either.
 */
export function VerifyEmail() {
  const { t } = useI18n();
  const token = useSearchParams().get("token") ?? "";
  const [state, setState] = useState<"idle" | "sending" | "done" | "invalid">(
    token.length >= 20 ? "idle" : "invalid",
  );
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setState("sending");
    setError(null);
    try {
      await authApi.verifyEmail(token);
      setState("done");
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) setState("invalid");
      else {
        setError(errorText(err, t));
        setState("idle");
      }
    }
  }

  if (state === "done") {
    return (
      <AuthCard title={t.verifyEmail.successTitle}>
        <div className="flex flex-col gap-4">
          <Alert kind="success">{t.verifyEmail.successText}</Alert>
          <Link
            href="/login"
            className="flex h-11 items-center justify-center rounded-lg bg-emerald-700 font-medium text-white hover:bg-emerald-800"
          >
            {t.common.signIn}
          </Link>
        </div>
      </AuthCard>
    );
  }

  if (state === "invalid") {
    return (
      <AuthCard title={t.verifyEmail.title}>
        <div className="flex flex-col gap-6">
          <Alert>
            {token ? t.verifyEmail.invalid : t.verifyEmail.missingToken}
          </Alert>
          <ResendForm />
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard title={t.verifyEmail.title} subtitle={t.verifyEmail.text}>
      <div className="flex flex-col gap-4">
        {error && <Alert>{error}</Alert>}
        <Button onClick={confirm} loading={state === "sending"}>
          {t.verifyEmail.submit}
        </Button>
      </div>
    </AuthCard>
  );
}

function ResendForm() {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!isValidEmail(email)) return setFieldError(t.validation.email);
    setSending(true);
    setError(null);
    try {
      await authApi.resendVerification(email.trim());
      setSent(true);
    } catch (err) {
      setError(errorText(err, t));
    } finally {
      setSending(false);
    }
  }

  if (sent) return <Alert kind="success">{t.verifyEmail.resent}</Alert>;
  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      <h2 className="font-medium">{t.verifyEmail.resendTitle}</h2>
      {error && <Alert>{error}</Alert>}
      <Field
        label={t.common.email}
        type="email"
        autoComplete="email"
        autoCapitalize="none"
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          setFieldError(undefined);
        }}
        error={fieldError}
      />
      <Button type="submit" loading={sending}>
        {t.verifyEmail.resendSubmit}
      </Button>
    </form>
  );
}

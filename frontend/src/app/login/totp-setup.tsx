"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Alert, AuthCard, Button, PageLoading } from "@/components/ui";
import { authApi } from "@/lib/api/auth";
import { errorText, isExpiredMfa } from "@/lib/api/errors";
import type { TotpSetupResponse } from "@/lib/api/types";
import { useAuth } from "@/lib/auth/auth-provider";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { isTotpCode } from "@/lib/validation";
import { CodeField } from "./code-field";
import { CopyButton } from "./copy-button";

/**
 * First login (FR-02 AC1, AC4): show the QR code, ask for one valid code to turn
 * 2FA on, and hand the recovery codes to the next step.
 */
export function TotpSetup({
  mfaToken,
  onActivated,
  onExpired,
}: {
  mfaToken: string;
  onActivated: (recoveryCodes: string[]) => void;
  onExpired: () => void;
}) {
  const { t } = useI18n();
  const { startSession } = useAuth();
  const [setup, setSetup] = useState<TotpSetupResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [fieldError, setFieldError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Every setup call makes a new secret, so it must run once per mfaToken (React
  // runs effects twice in development, and a second call would invalidate the QR code).
  const requested = useRef<string | null>(null);
  useEffect(() => {
    if (requested.current === mfaToken) return;
    requested.current = mfaToken;
    authApi
      .setupTotp(mfaToken)
      .then(setSetup)
      .catch((err) => {
        if (isExpiredMfa(err)) onExpired();
        else setLoadError(errorText(err, t));
      });
  }, [mfaToken, onExpired, t]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!isTotpCode(code)) return setFieldError(t.validation.totp);
    setFieldError(undefined);
    setSubmitting(true);
    try {
      const { recoveryCodes, ...session } = await authApi.activateTotp(
        mfaToken,
        code,
      );
      await startSession(session);
      onActivated(recoveryCodes);
    } catch (err) {
      if (isExpiredMfa(err)) return onExpired();
      setFormError(errorText(err, t));
      setCode("");
      setSubmitting(false);
    }
  }

  if (loadError)
    return (
      <AuthCard title={t.setup2fa.title}>
        <Alert>{loadError}</Alert>
      </AuthCard>
    );
  if (!setup) return <PageLoading />;

  return (
    <AuthCard title={t.setup2fa.title} subtitle={t.setup2fa.intro} wide>
      <ol className="flex flex-col gap-5 text-sm">
        <li>
          <StepNumber n={1} />
          {t.setup2fa.step1}
        </li>
        <li>
          <StepNumber n={2} />
          {t.setup2fa.step2}
          <div className="mt-3 flex flex-col items-center gap-3">
            {/* A data: URL made by the API, so next/image adds nothing here. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={setup.qrCodeDataUrl}
              alt={t.setup2fa.qrAlt}
              width={200}
              height={200}
              className="rounded-lg border border-zinc-200 bg-white p-2 dark:border-zinc-700"
            />
            <details className="w-full text-center">
              <summary className="cursor-pointer text-emerald-700 dark:text-emerald-400">
                {t.setup2fa.cantScan}
              </summary>
              <div className="mt-2 flex items-center justify-center gap-2">
                <code className="break-all rounded bg-zinc-100 px-2 py-1 font-mono text-sm dark:bg-zinc-800">
                  {setup.secret.match(/.{1,4}/g)?.join(" ")}
                </code>
                <CopyButton text={setup.secret} />
              </div>
            </details>
          </div>
        </li>
        <li>
          <StepNumber n={3} />
          {t.setup2fa.step3}
          <form
            noValidate
            onSubmit={onSubmit}
            className="mt-3 flex flex-col gap-4"
          >
            {formError && <Alert>{formError}</Alert>}
            <CodeField
              label={t.login.code}
              value={code}
              onChange={setCode}
              error={fieldError}
            />
            <Button type="submit" loading={submitting}>
              {t.setup2fa.activate}
            </Button>
          </form>
        </li>
      </ol>
    </AuthCard>
  );
}

function StepNumber({ n }: { n: number }) {
  return (
    <span className="mr-2 inline-flex size-6 items-center justify-center rounded-full bg-emerald-700 text-xs font-semibold text-white">
      {n}
    </span>
  );
}

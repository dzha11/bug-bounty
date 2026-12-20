"use client";

import { useState, type FormEvent } from "react";
import { Alert, AuthCard, Button, Field } from "@/components/ui";
import { authApi } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { errorText, isExpiredMfa } from "@/lib/api/errors";
import { useAuth } from "@/lib/auth/auth-provider";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { isTotpCode } from "@/lib/validation";
import { CodeField } from "./code-field";

/** Login step 2: a code from the authenticator app, or a one-time recovery code. */
export function SecondFactorForm({
  mfaToken,
  onSignedIn,
  onExpired,
  onStartOver,
}: {
  mfaToken: string;
  onSignedIn: () => void;
  onExpired: () => void;
  onStartOver: () => void;
}) {
  const { t } = useI18n();
  const { startSession } = useAuth();
  const [mode, setMode] = useState<"totp" | "recovery">("totp");
  const [code, setCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [fieldError, setFieldError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [locked, setLocked] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (mode === "totp" && !isTotpCode(code))
      return setFieldError(t.validation.totp);
    if (mode === "recovery" && recoveryCode.trim().length < 16)
      return setFieldError(t.validation.recoveryCode);
    setFieldError(undefined);

    setSubmitting(true);
    try {
      const session = await authApi.verifySecondFactor(
        mfaToken,
        mode === "totp" ? { code } : { recoveryCode: recoveryCode.trim() },
      );
      await startSession(session);
      onSignedIn();
    } catch (err) {
      if (isExpiredMfa(err)) return onExpired();
      setFormError(errorText(err, t));
      if (err instanceof ApiError && err.status === 423) setLocked(true);
      setCode("");
      setSubmitting(false);
    }
  }

  const switchMode = () => {
    setMode((m) => (m === "totp" ? "recovery" : "totp"));
    setFieldError(undefined);
    setFormError(null);
  };

  return (
    <AuthCard
      title={mode === "totp" ? t.login.totpTitle : t.login.recoveryTitle}
      subtitle={mode === "totp" ? t.login.totpText : t.login.recoveryText}
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {formError && <Alert>{formError}</Alert>}
        {mode === "totp" ? (
          <CodeField
            label={t.login.code}
            value={code}
            onChange={setCode}
            error={fieldError}
          />
        ) : (
          <Field
            label={t.login.recoveryCode}
            name="recoveryCode"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="XXXX-XXXX-XXXX-XXXX"
            maxLength={24}
            value={recoveryCode}
            onChange={(e) => setRecoveryCode(e.target.value)}
            error={fieldError}
            autoFocus
            className="font-mono"
          />
        )}
        <Button type="submit" loading={submitting} disabled={locked}>
          {t.login.verify}
        </Button>
        <div className="flex flex-wrap justify-between gap-2">
          <Button type="button" variant="link" onClick={switchMode}>
            {mode === "totp" ? t.login.useRecovery : t.login.useTotp}
          </Button>
          <Button type="button" variant="link" onClick={onStartOver}>
            {t.login.startOver}
          </Button>
        </div>
      </form>
    </AuthCard>
  );
}

"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert, AuthCard, Button, PasswordField } from "@/components/ui";
import { authApi } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { errorText, fieldErrorTexts } from "@/lib/api/errors";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { checkPassword } from "@/lib/validation";

/** Opened from the invitation e-mail: /accept-invite?token=... (staff accounts). */
export function AcceptInviteForm() {
  const { t } = useI18n();
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>(
    {},
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "sending" | "done" | "invalid">(
    token.length >= 20 ? "idle" : "invalid",
  );

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const found: typeof errors = {};
    const problem = checkPassword(password);
    if (problem === "short") found.password = t.validation.passwordShort;
    if (problem === "long") found.password = t.validation.passwordLong;
    if (confirm !== password) found.confirm = t.validation.passwordMismatch;
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setState("sending");
    try {
      await authApi.acceptInvite(token, password);
      setState("done");
    } catch (err) {
      const fields = fieldErrorTexts(err, t);
      if (fields.password) {
        setErrors({ password: fields.password });
        setState("idle");
      } else if (err instanceof ApiError && err.status === 400) {
        setState("invalid");
      } else {
        setFormError(errorText(err, t));
        setState("idle");
      }
    }
  }

  if (state === "done") {
    return (
      <AuthCard title={t.acceptInvite.successTitle}>
        <div className="flex flex-col gap-4">
          <Alert kind="success">{t.acceptInvite.successText}</Alert>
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
      <AuthCard title={t.acceptInvite.title}>
        <Alert>
          {token ? t.acceptInvite.invalid : t.acceptInvite.missingToken}
        </Alert>
      </AuthCard>
    );
  }

  return (
    <AuthCard title={t.acceptInvite.title} subtitle={t.acceptInvite.text}>
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {formError && <Alert>{formError}</Alert>}
        <PasswordField
          label={t.common.password}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          hint={t.register.passwordHint}
        />
        <PasswordField
          label={t.common.confirmPassword}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          error={errors.confirm}
        />
        <Button type="submit" loading={state === "sending"}>
          {t.acceptInvite.submit}
        </Button>
      </form>
    </AuthCard>
  );
}

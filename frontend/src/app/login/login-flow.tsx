"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Alert, AuthCard, Button, Field, PageLoading, PasswordField } from "@/components/ui";
import { authApi } from "@/lib/api/auth";
import { errorText, isPendingVerification } from "@/lib/api/errors";
import { useAuth } from "@/lib/auth/auth-provider";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { isValidEmail } from "@/lib/validation";
import { ResendLink } from "../register/register-form";
import { RecoveryCodes } from "./recovery-codes";
import { SecondFactorForm } from "./second-factor-form";
import { TotpSetup } from "./totp-setup";

/**
 * Two-step sign-in (FR-02):
 *   1. e-mail + password -> short-lived mfaToken and what to do next;
 *   2a. first login: set up the authenticator (QR code), activate with a code,
 *       then show the 10 recovery codes once;
 *   2b. later logins: TOTP code or a recovery code.
 * The mfaToken stays in component state only. A reload starts over at step 1.
 *
 * Next.js keeps the state of pages you left (so Back is instant). The flow therefore
 * goes back to step 1 as soon as it finishes, so the next visit, for example after
 * signing out, starts clean and no mfaToken is left behind.
 */
type Step =
  | { name: "password"; notice?: string }
  | { name: "totp"; mfaToken: string }
  | { name: "setup"; mfaToken: string }
  | { name: "recoveryCodes"; codes: string[] };

/** Only same-site paths, so ?next= can't send the user to another site. */
function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/me";
}

export function LoginFlow() {
  const { t } = useI18n();
  const { status } = useAuth();
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const [step, setStep] = useState<Step>({ name: "password" });

  // Already signed in (for example after a reload): nothing to do here.
  const alreadySignedIn = status === "signedIn" && step.name === "password";
  useEffect(() => {
    if (alreadySignedIn) router.replace(next);
  }, [alreadySignedIn, next, router]);

  if (status === "loading" || alreadySignedIn) return <PageLoading />;

  const expired = () =>
    setStep({ name: "password", notice: t.login.expired });
  const finish = () => {
    setStep({ name: "password" });
    router.replace(next);
  };

  switch (step.name) {
    case "password":
      return (
        <PasswordStep
          notice={step.notice}
          onDone={(res) =>
            setStep(
              res.next === "setup_totp"
                ? { name: "setup", mfaToken: res.mfaToken }
                : { name: "totp", mfaToken: res.mfaToken },
            )
          }
        />
      );
    case "totp":
      return (
        <SecondFactorForm
          mfaToken={step.mfaToken}
          onExpired={expired}
          onSignedIn={finish}
          onStartOver={() => setStep({ name: "password" })}
        />
      );
    case "setup":
      return (
        <TotpSetup
          mfaToken={step.mfaToken}
          onExpired={expired}
          onActivated={(codes) => setStep({ name: "recoveryCodes", codes })}
        />
      );
    case "recoveryCodes":
      return (
        <RecoveryCodes
          codes={step.codes}
          onFinish={finish}
        />
      );
  }
}

function PasswordStep({
  notice,
  onDone,
}: {
  notice?: string;
  onDone: (res: Awaited<ReturnType<typeof authApi.login>>) => void;
}) {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>(
    {},
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setPendingEmail(null);
    const found: typeof errors = {};
    if (!isValidEmail(email)) found.email = t.validation.email;
    if (!password) found.password = t.validation.required;
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      onDone(await authApi.login(email.trim(), password));
    } catch (err) {
      setFormError(errorText(err, t));
      if (isPendingVerification(err)) setPendingEmail(email.trim());
      setPassword("");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard title={t.login.title}>
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {notice && !formError && <Alert kind="info">{notice}</Alert>}
        {formError && <Alert>{formError}</Alert>}
        {pendingEmail && <ResendLink email={pendingEmail} />}
        <Field
          label={t.common.email}
          name="email"
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          autoFocus
        />
        <PasswordField
          label={t.common.password}
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
        />
        <Button type="submit" loading={submitting}>
          {t.login.submit}
        </Button>
        <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">
          {t.login.noAccount}{" "}
          <Link
            href="/register"
            className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
          >
            {t.common.register}
          </Link>
        </p>
      </form>
    </AuthCard>
  );
}

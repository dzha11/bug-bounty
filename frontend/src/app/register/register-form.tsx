"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthCard, Alert, Button, Field, PasswordField } from "@/components/ui";
import { authApi } from "@/lib/api/auth";
import { errorText, fieldErrorTexts } from "@/lib/api/errors";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { Messages } from "@/lib/i18n/messages/en";
import {
  checkPassword,
  isValidEmail,
  isValidIin,
  normalizePhone,
} from "@/lib/validation";

interface Values {
  fullName: string;
  iin: string;
  phone: string;
  email: string;
  password: string;
  confirm: string;
}
type Errors = Partial<Record<keyof Values, string>>;

const EMPTY: Values = {
  fullName: "",
  iin: "",
  phone: "",
  email: "",
  password: "",
  confirm: "",
};

function validate(v: Values, t: Messages): Errors {
  const e: Errors = {};
  if (v.fullName.trim().length < 2) e.fullName = t.validation.fullName;
  if (!isValidIin(v.iin.trim())) e.iin = t.validation.iin;
  if (!normalizePhone(v.phone)) e.phone = t.validation.phone;
  if (!isValidEmail(v.email)) e.email = t.validation.email;
  const pw = checkPassword(v.password, v.email);
  if (pw === "short") e.password = t.validation.passwordShort;
  else if (pw === "long") e.password = t.validation.passwordLong;
  else if (pw === "email") e.password = t.validation.passwordEmail;
  if (v.confirm !== v.password) e.confirm = t.validation.passwordMismatch;
  return e;
}

export function RegisterForm() {
  const { t } = useI18n();
  const [values, setValues] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [doneFor, setDoneFor] = useState<string | null>(null);

  const set =
    (key: keyof Values) => (e: React.ChangeEvent<HTMLInputElement>) => {
      setValues((v) => ({ ...v, [key]: e.target.value }));
      if (errors[key]) setErrors((x) => ({ ...x, [key]: undefined }));
    };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const found = validate(values, t);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      await authApi.register({
        fullName: values.fullName.trim(),
        iin: values.iin.trim(),
        phone: normalizePhone(values.phone)!,
        email: values.email.trim(),
        password: values.password,
      });
      setDoneFor(values.email.trim().toLowerCase());
      setValues(EMPTY);
    } catch (err) {
      const fields = fieldErrorTexts(err, t);
      if (Object.keys(fields).length > 0) setErrors(fields);
      else setFormError(errorText(err, t));
    } finally {
      setSubmitting(false);
    }
  }

  if (doneFor) return <CheckEmail email={doneFor} />;

  return (
    <AuthCard title={t.register.title} subtitle={t.register.subtitle}>
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {formError && <Alert>{formError}</Alert>}
        <Field
          label={t.register.fullName}
          name="fullName"
          autoComplete="name"
          placeholder={t.register.fullNamePlaceholder}
          value={values.fullName}
          onChange={set("fullName")}
          error={errors.fullName}
          maxLength={200}
          required
        />
        <Field
          label={t.register.iin}
          name="iin"
          inputMode="numeric"
          autoComplete="off"
          placeholder="990101300122"
          value={values.iin}
          onChange={set("iin")}
          error={errors.iin}
          hint={t.register.iinHint}
          maxLength={12}
          required
        />
        <Field
          label={t.register.phone}
          name="phone"
          type="tel"
          autoComplete="tel"
          placeholder="+7 701 123 45 67"
          value={values.phone}
          onChange={set("phone")}
          error={errors.phone}
          hint={t.register.phoneHint}
          required
        />
        <Field
          label={t.common.email}
          name="email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          value={values.email}
          onChange={set("email")}
          error={errors.email}
          required
        />
        <PasswordField
          label={t.common.password}
          name="password"
          autoComplete="new-password"
          value={values.password}
          onChange={set("password")}
          error={errors.password}
          hint={t.register.passwordHint}
          required
        />
        <PasswordField
          label={t.common.confirmPassword}
          name="confirm"
          autoComplete="new-password"
          value={values.confirm}
          onChange={set("confirm")}
          error={errors.confirm}
          required
        />
        <Button type="submit" loading={submitting}>
          {t.register.submit}
        </Button>
        <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">
          {t.register.haveAccount}{" "}
          <Link href="/login" className="font-medium text-emerald-700 hover:underline dark:text-emerald-400">
            {t.common.signIn}
          </Link>
        </p>
      </form>
    </AuthCard>
  );
}

function CheckEmail({ email }: { email: string }) {
  const { t, format } = useI18n();
  return (
    <AuthCard title={t.register.doneTitle}>
      <div className="flex flex-col gap-4">
        <p>{format(t.register.doneText, { email })}</p>
        {process.env.NODE_ENV !== "production" && (
          <Alert kind="info">{t.register.devHint}</Alert>
        )}
        <ResendLink email={email} />
        <Link
          href="/login"
          className="text-center text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-400"
        >
          {t.common.signIn}
        </Link>
      </div>
    </AuthCard>
  );
}

/** Asks for a new confirmation link. The API answers the same whether or not the account exists. */
export function ResendLink({ email }: { email: string }) {
  const { t } = useI18n();
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  if (state === "sent") return <Alert kind="success">{t.register.resent}</Alert>;
  return (
    <div className="flex flex-col gap-2">
      {error && <Alert>{error}</Alert>}
      <Button
        type="button"
        variant="secondary"
        loading={state === "sending"}
        onClick={async () => {
          setState("sending");
          setError(null);
          try {
            await authApi.resendVerification(email);
            setState("sent");
          } catch (err) {
            setError(errorText(err, t));
            setState("idle");
          }
        }}
      >
        {t.register.resend}
      </Button>
    </div>
  );
}

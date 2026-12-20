"use client";

import { Field } from "@/components/ui";

/** 6-digit TOTP input. Safari and iOS offer codes from Passwords through one-time-code. */
export function CodeField({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
}) {
  return (
    <Field
      label={label}
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]*"
      maxLength={6}
      placeholder="123456"
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
      error={error}
      autoFocus
      className="text-center font-mono text-xl tracking-[0.4em]"
    />
  );
}

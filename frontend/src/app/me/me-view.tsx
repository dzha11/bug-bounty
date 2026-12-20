"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { PageLoading } from "@/components/ui";
import { useAuth } from "@/lib/auth/auth-provider";
import { useI18n } from "@/lib/i18n/i18n-provider";

/** The signed-in user's profile, roles and permissions (GET /api/auth/me). */
export function MeView() {
  const { t, locale } = useI18n();
  const { status, user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "signedOut") router.replace("/login?next=/me");
  }, [status, router]);

  if (status !== "signedIn" || !user) return <PageLoading />;

  const dateLocale = { kk: "kk-KZ", ru: "ru-RU", en: "en-GB" }[locale];

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-12">
      <h1 className="text-2xl font-semibold tracking-tight">{t.me.title}</h1>
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-[max-content_1fr]">
          <Row label={t.me.fullName}>{user.fullName}</Row>
          <Row label={t.me.email}>{user.email}</Row>
          <Row label={t.me.phone}>{user.phone ?? "—"}</Row>
          <Row label={t.me.iin}>
            <span className="font-mono">{user.iin ?? "—"}</span>
          </Row>
          <Row label={t.me.roles}>
            <span className="flex flex-wrap gap-1.5">
              {user.roles.map((r) => (
                <span
                  key={r}
                  className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-200"
                >
                  {t.roles[r] ?? r}
                </span>
              ))}
            </span>
          </Row>
          <Row label={t.me.twoFactor}>
            {user.twoFactorEnabled ? t.me.on : t.me.off}
          </Row>
          <Row label={t.me.memberSince}>
            {new Date(user.createdAt).toLocaleDateString(dateLocale, {
              year: "numeric",
              month: "long",
              day: "numeric",
            })}
          </Row>
        </dl>
      </section>
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="mb-3 font-medium">{t.me.permissions}</h2>
        <ul className="flex flex-wrap gap-1.5">
          {user.permissions.map((p) => (
            <li
              key={p}
              className="rounded-md bg-zinc-100 px-2 py-0.5 font-mono text-xs dark:bg-zinc-800"
            >
              {p}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-sm text-zinc-500 dark:text-zinc-400">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </>
  );
}

"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth/auth-provider";
import { useI18n } from "@/lib/i18n/i18n-provider";

export default function Home() {
  const { t } = useI18n();
  const { status } = useAuth();
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-24">
      <header className="flex flex-col gap-3">
        <h1 className="text-4xl font-semibold tracking-tight">
          {t.common.appName}
        </h1>
        <p className="text-lg text-zinc-600 dark:text-zinc-400">
          {t.home.tagline}
        </p>
      </header>
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-medium">{t.home.howItWorks}</h2>
        <ol className="list-decimal space-y-1 pl-6">
          {t.home.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>
      {status === "signedOut" && (
        <div className="flex flex-wrap gap-3">
          <Link
            href="/register"
            className="rounded-lg bg-emerald-700 px-4 py-2.5 font-medium text-white hover:bg-emerald-800"
          >
            {t.home.getStarted}
          </Link>
          <Link
            href="/login"
            className="rounded-lg border border-zinc-300 px-4 py-2.5 font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            {t.common.signIn}
          </Link>
        </div>
      )}
      <p className="text-sm text-zinc-500">{t.home.wip}</p>
    </main>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth/auth-provider";
import {
  LOCALE_NAMES,
  LOCALES,
  useI18n,
  type Locale,
} from "@/lib/i18n/i18n-provider";

export function Header() {
  const { t, locale, setLocale } = useI18n();
  const { status, user, signOut } = useAuth();
  const router = useRouter();

  return (
    <header className="border-b border-zinc-200 dark:border-zinc-800">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-4 px-4">
        <Link href="/" className="font-semibold tracking-tight">
          {t.common.appName}
        </Link>
        <nav className="flex items-center gap-3 text-sm">
          <label className="sr-only" htmlFor="locale">
            {t.common.language}
          </label>
          <select
            id="locale"
            value={locale}
            onChange={(e) => setLocale(e.target.value as Locale)}
            className="h-8 rounded-md border border-zinc-300 bg-transparent px-1.5 text-sm dark:border-zinc-700"
          >
            {LOCALES.map((l) => (
              <option key={l} value={l}>
                {LOCALE_NAMES[l]}
              </option>
            ))}
          </select>
          {status === "signedIn" && user ? (
            <>
              <Link href="/me" className="hidden hover:underline sm:inline">
                {user.fullName}
              </Link>
              <button
                type="button"
                onClick={async () => {
                  await signOut();
                  router.push("/login");
                }}
                className="rounded-md px-2 py-1 font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                {t.common.signOut}
              </button>
            </>
          ) : status === "signedOut" ? (
            <>
              <Link href="/login" className="rounded-md px-2 py-1 font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800">
                {t.common.signIn}
              </Link>
              <Link
                href="/register"
                className="rounded-md bg-emerald-700 px-3 py-1.5 font-medium text-white hover:bg-emerald-800"
              >
                {t.common.register}
              </Link>
            </>
          ) : null}
        </nav>
      </div>
    </header>
  );
}

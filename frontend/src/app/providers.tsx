"use client";

import type { ReactNode } from "react";
import { Header } from "@/components/header";
import { AuthProvider } from "@/lib/auth/auth-provider";
import { I18nProvider } from "@/lib/i18n/i18n-provider";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <I18nProvider>
      <AuthProvider>
        <Header />
        {children}
      </AuthProvider>
    </I18nProvider>
  );
}

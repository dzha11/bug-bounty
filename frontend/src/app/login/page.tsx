import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoading } from "@/components/ui";
import { LoginFlow } from "./login-flow";

export const metadata: Metadata = { title: "Sign in · CyberHunt KZ" };

export default function LoginPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <LoginFlow />
    </Suspense>
  );
}

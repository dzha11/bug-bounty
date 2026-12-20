import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoading } from "@/components/ui";
import { VerifyEmail } from "./verify-email";

export const metadata: Metadata = {
  title: "Confirm e-mail · CyberHunt KZ",
  // The token is in the URL: don't leak it to other sites through the Referer header.
  referrer: "no-referrer",
};

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <VerifyEmail />
    </Suspense>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoading } from "@/components/ui";
import { AcceptInviteForm } from "./accept-invite-form";

export const metadata: Metadata = {
  title: "Set password · CyberHunt KZ",
  referrer: "no-referrer",
};

export default function AcceptInvitePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <AcceptInviteForm />
    </Suspense>
  );
}

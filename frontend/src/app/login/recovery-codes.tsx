"use client";

import { useState } from "react";
import { AuthCard, Button } from "@/components/ui";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { CopyButton } from "./copy-button";

/** Shown once, right after 2FA is turned on (FR-02 AC4). */
export function RecoveryCodes({
  codes,
  onFinish,
}: {
  codes: string[];
  onFinish: () => void;
}) {
  const { t } = useI18n();
  const [saved, setSaved] = useState(false);
  const fileText = `${t.recovery.fileHeader}\n\n${codes.join("\n")}\n`;

  function download() {
    const url = URL.createObjectURL(
      new Blob([fileText], { type: "text/plain;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "cyberhunt-recovery-codes.txt";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <AuthCard title={t.recovery.title} subtitle={t.recovery.text} wide>
      <div className="flex flex-col gap-5">
        <ul
          aria-label={t.recovery.title}
          className="grid grid-cols-1 gap-2 rounded-lg bg-zinc-100 p-4 font-mono text-sm sm:grid-cols-2 dark:bg-zinc-800"
        >
          {codes.map((c) => (
            <li key={c} className="select-all text-center">
              {c}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={codes.join("\n")} label={t.recovery.copyAll} />
          <Button type="button" variant="secondary" onClick={download}>
            {t.recovery.download}
          </Button>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={saved}
            onChange={(e) => setSaved(e.target.checked)}
            className="size-4 accent-emerald-700"
          />
          {t.recovery.confirm}
        </label>
        <Button type="button" disabled={!saved} onClick={onFinish}>
          {t.recovery.finish}
        </Button>
      </div>
    </AuthCard>
  );
}

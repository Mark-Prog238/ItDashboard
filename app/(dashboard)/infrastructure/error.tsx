"use client";

import Link from "next/link";
import { AlertTriangleIcon, RotateCcwIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useTranslations } from "@/lib/i18n/client";

export default function InfrastructureError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations();

  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-md space-y-4 rounded-xl border bg-card p-6 text-center shadow-xs">
        <div className="mx-auto flex size-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertTriangleIcon className="size-5" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-semibold">
            {t("errors.infraLoadErrorTitle")}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t("errors.infraLoadErrorDesc")}
          </p>
          {error.digest ? (
            <p className="pt-1 font-mono text-[11px] text-muted-foreground">
              {t("errors.digestLabel")} {error.digest}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          <Button type="button" size="sm" onClick={reset}>
            <RotateCcwIcon className="size-3.5" aria-hidden="true" />
            {t("errors.tryAgain")}
          </Button>
          <Link
            href="/dashboard"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            {t("common.backToDashboard")}
          </Link>
        </div>
      </div>
    </div>
  );
}

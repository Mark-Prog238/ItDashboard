"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { AlertTriangleIcon, RotateCcwIcon } from "lucide-react";
import { BrandLogo } from "@/components/layout/brand-logo";
import { ProtectedFooter } from "@/components/layout/protected-footer";
import { EASE_OUT } from "@/components/motion/motion-primitives";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useTranslations } from "@/lib/i18n/client";

export default function GlobalErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations();

  return (
    <div className="flex min-h-svh w-full flex-col bg-background">
      <main className="flex flex-1 items-center justify-center p-4 md:p-8">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: EASE_OUT }}
          className="w-full max-w-md"
        >
          <Card className="overflow-hidden border-destructive/30 shadow-xs">
            <div className="h-1 w-full bg-destructive" aria-hidden="true" />
            <CardHeader className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <BrandLogo subtitle={t("errors.systemErrorSubtitle")} />
                <span className="rounded-md border border-destructive/30 bg-destructive/10 px-2 py-0.5 font-mono text-xs font-medium tabular-nums text-destructive">
                  {t("errors.errorBadge")}
                </span>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <div className="flex size-8 items-center justify-center rounded-md bg-destructive/10 text-destructive">
                  <AlertTriangleIcon className="size-4" />
                </div>
                <CardTitle className="text-lg font-semibold tracking-tight">
                  {t("errors.somethingWentWrong")}
                </CardTitle>
              </div>
              <CardDescription>
                {t("errors.somethingWentWrongDesc")}
                {error?.digest ? (
                  <span className="mt-1 block font-mono text-xs tabular-nums text-muted-foreground">
                    {t("errors.digestLabel")} {error.digest}
                  </span>
                ) : null}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2">
              <Button type="button" onClick={() => reset()} className="gap-1.5">
                <RotateCcwIcon className="size-4" />
                {t("errors.tryAgain")}
              </Button>
              <Button variant="outline" render={<Link href="/dashboard" />}>
                {t("common.backToDashboard")}
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      </main>
      <ProtectedFooter />
    </div>
  );
}

"use client";

import Link from "next/link";
import { ArrowLeftIcon, FileQuestionIcon } from "lucide-react";
import { BrandLogo } from "@/components/layout/brand-logo";
import { ProtectedFooter } from "@/components/layout/protected-footer";
import { FadeIn } from "@/components/motion/motion-primitives";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useTranslations } from "@/lib/i18n/client";

export default function NotFound() {
  const t = useTranslations();

  return (
    <div className="flex min-h-svh w-full flex-col bg-background">
      <main className="flex flex-1 items-center justify-center p-4 md:p-8">
        <FadeIn className="w-full max-w-md">
          <Card className="overflow-hidden border-border/80 shadow-xs">
            <div className="h-1 w-full bg-primary" aria-hidden="true" />
            <CardHeader className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <BrandLogo subtitle={t("errors.notFoundSubtitle")} />
                <span className="rounded-md border border-border/70 bg-muted/60 px-2 py-0.5 font-mono text-xs font-medium tabular-nums text-muted-foreground">
                  HTTP 404
                </span>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <div className="flex size-8 items-center justify-center rounded-md bg-muted text-muted-foreground">
                  <FileQuestionIcon className="size-4" />
                </div>
                <CardTitle className="text-lg font-semibold tracking-tight">
                  {t("errors.pageNotFoundTitle")}
                </CardTitle>
              </div>
              <CardDescription>{t("errors.pageNotFoundDesc")}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2">
              <Button render={<Link href="/dashboard" />} className="gap-1.5">
                <ArrowLeftIcon className="size-4" />
                {t("common.backToDashboard")}
              </Button>
              <Button variant="outline" render={<Link href="/" />}>
                {t("errors.goToSignIn")}
              </Button>
            </CardContent>
          </Card>
        </FadeIn>
      </main>
      <ProtectedFooter />
    </div>
  );
}

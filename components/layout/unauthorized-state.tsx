"use client";

import Link from "next/link";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useTranslations } from "@/lib/i18n/client";

export interface UnauthorizedStateProps {
  title?: string;
  description?: string;
  backHref?: string;
  backLabel?: string;
}

export function UnauthorizedState({
  title,
  description,
  backHref = "/dashboard",
  backLabel,
}: UnauthorizedStateProps) {
  const t = useTranslations();
  const resolvedTitle = title ?? t("common.accessRestricted");
  const resolvedDescription =
    description ?? t("common.accessRestrictedDescription");
  const resolvedBackLabel = backLabel ?? t("common.backToDashboard");

  return (
    <div className="flex min-h-[60vh] w-full items-center justify-center p-6">
      <Card className="w-full max-w-md border-destructive/20">
        <CardHeader className="gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
            <ShieldAlert className="size-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <CardTitle>{resolvedTitle}</CardTitle>
            <CardDescription>{resolvedDescription}</CardDescription>
          </div>
        </CardHeader>
        <CardFooter className="justify-end">
          <Link
            href={backHref}
            className={buttonVariants({ variant: "outline" })}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {resolvedBackLabel}
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}

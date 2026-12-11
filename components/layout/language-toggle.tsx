"use client";

import * as React from "react";
import { Languages } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/lib/i18n/client";

export function LanguageToggle({
  variant = "outline",
}: {
  variant?: "outline" | "ghost";
}) {
  const { locale, setLocale, isUpdating, t } = useLocale();
  const nextLocale = locale === "sl" ? "en" : "sl";
  const label =
    locale === "sl" ? t("common.switchToEn") : t("common.switchToSl");

  return (
    <Button
      type="button"
      variant={variant}
      size="sm"
      disabled={isUpdating}
      onClick={() => void setLocale(nextLocale)}
      aria-label={label}
      title={label}
      className="gap-1.5 font-mono text-xs uppercase"
    >
      <Languages className="size-3.5" aria-hidden="true" />
      <span>{locale.toUpperCase()}</span>
    </Button>
  );
}

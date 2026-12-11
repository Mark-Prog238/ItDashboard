"use client";

import * as React from "react";
import { Check, Languages } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import { useLocale } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/config";
import { translate } from "@/lib/i18n/translate";
import { cn } from "cn";

const OPTIONS: Array<{
  code: Locale;
  flagLabel: string;
  nativeName: string;
  isDefault?: boolean;
}> = [
  {
    code: "sl",
    flagLabel: "SL",
    nativeName: "Slovenščina",
    isDefault: true,
  },
  {
    code: "en",
    flagLabel: "EN",
    nativeName: "English",
  },
];

export function LanguageSettingsCard() {
  const { locale, setLocale, isUpdating, t } = useLocale();

  const handleSelect = async (next: Locale) => {
    if (next === locale || isUpdating) return;
    await setLocale(next);
    toast.add({
      title: translate(next, "settings.languageChangedTitle"),
      description:
        next === "sl"
          ? translate(next, "settings.languageChangedDescSl")
          : translate(next, "settings.languageChangedDescEn"),
      type: "success",
    });
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Languages className="size-4" aria-hidden="true" />
          </span>
          <div>
            <CardTitle className="text-base">
              {t("settings.languageCardTitle")}
            </CardTitle>
            <CardDescription className="text-xs">
              {t("settings.languageCardDescription")}
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {OPTIONS.map((opt) => {
            const active = locale === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                disabled={isUpdating}
                onClick={() => void handleSelect(opt.code)}
                aria-pressed={active}
                className={cn(
                  "flex items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "border-primary bg-primary/5 text-foreground shadow-xs"
                    : "border-border bg-card text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                )}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={cn(
                      "flex size-8 items-center justify-center rounded-md font-mono text-xs font-semibold",
                      active
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {opt.flagLabel}
                  </span>
                  <div>
                    <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                      <span>{opt.nativeName}</span>
                      {opt.isDefault ? (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {t("settings.languageDefaultBadge")}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {opt.code.toUpperCase()}
                    </p>
                  </div>
                </div>
                {active ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                    <Check className="size-3" aria-hidden="true" />
                    {t("settings.languageActiveBadge")}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

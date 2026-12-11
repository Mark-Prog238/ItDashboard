/* eslint-disable @next/next/no-img-element */
"use client";

import { cn } from "cn";
import { useTranslations } from "@/lib/i18n/client";

export interface BrandLogoProps {
  className?: string;
  imgClassName?: string;
  showSubtitle?: boolean;
  subtitle?: string;
}

export function BrandLogo({
  className,
  imgClassName,
  showSubtitle = true,
  subtitle,
}: BrandLogoProps) {
  const t = useTranslations();
  const resolvedSubtitle = subtitle ?? t("common.brandSubtitle");

  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <img
        src="/logo-white-black_text_transparent.png"
        alt="Butan Plin"
        width={132}
        height={32}
        loading="eager"
        decoding="sync"
        className={cn("block h-7 w-auto object-contain dark:hidden", imgClassName)}
      />
      <img
        src="/logo-white-white_text_transparent.png"
        alt="Butan Plin"
        width={132}
        height={32}
        loading="eager"
        decoding="sync"
        className={cn("hidden h-7 w-auto object-contain dark:block", imgClassName)}
      />
      {showSubtitle ? (
        <span className="truncate border-l border-border pl-2.5 text-xs font-medium tracking-tight text-muted-foreground">
          {resolvedSubtitle}
        </span>
      ) : null}
    </div>
  );
}

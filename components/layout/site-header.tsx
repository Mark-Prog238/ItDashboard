"use client";

import { PanelLeftIcon } from "lucide-react";
import { SearchForm } from "./search-form";
import { ThemeToggle } from "./theme-toggle";
import { LanguageToggle } from "./language-toggle";
import { BrandLogo } from "./brand-logo";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useSidebar } from "@/components/ui/sidebar";
import { useTranslations } from "@/lib/i18n/client";

export function SiteHeader() {
  const { toggleSidebar } = useSidebar();
  const t = useTranslations();
  const toggleLabel = t("common.toggleSidebar");

  return (
    <header className="sticky top-0 z-50 flex w-full items-center border-b bg-background/95 backdrop-blur-xs">
      <div className="flex h-(--header-height) w-full items-center gap-2 px-3 sm:px-4">
        <Button
          type="button"
          className="h-8 w-8 shrink-0"
          variant="ghost"
          size="icon"
          aria-label={toggleLabel}
          title={toggleLabel}
          onClick={toggleSidebar}
        >
          <PanelLeftIcon className="size-4" />
          <span className="sr-only">{toggleLabel}</span>
        </Button>
        <Separator
          orientation="vertical"
          className="mr-1 data-vertical:h-4 data-vertical:self-auto"
        />
        <BrandLogo
          showSubtitle={false}
          className="hidden sm:flex"
          imgClassName="h-6"
        />
        <div className="ml-auto flex items-center gap-2">
          <SearchForm className="w-36 sm:w-60" />
          <LanguageToggle variant="ghost" />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

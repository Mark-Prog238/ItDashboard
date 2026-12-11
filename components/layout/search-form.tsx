"use client";

import * as React from "react";
import { SearchIcon } from "lucide-react";
import { Label } from "@/components/ui/label";
import { SidebarInput } from "@/components/ui/sidebar";
import { useTranslations } from "@/lib/i18n/client";

export function SearchForm({
  onSubmit,
  ...props
}: React.ComponentProps<"form">) {
  const t = useTranslations();

  return (
    <form
      onSubmit={onSubmit ?? ((event) => event.preventDefault())}
      role="search"
      {...props}
    >
      <div className="relative">
        <Label htmlFor="search" className="sr-only">
          {t("common.search")}
        </Label>
        <SidebarInput
          id="search"
          type="search"
          placeholder={t("nav.searchPlaceholder")}
          maxLength={120}
          className="h-8 pl-7 text-xs sm:text-sm"
        />
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 opacity-50 select-none" />
      </div>
    </form>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { ChevronRightIcon, SettingsIcon } from "lucide-react";
import { EASE_OUT } from "@/components/motion/motion-primitives";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar";
import { extractInternalPathname, isSafeNavUrl } from "@/features/navbar/types";
import { useLocale } from "@/lib/i18n/client";
import { resolveNavLabel } from "@/lib/i18n/translate";

function normalizeRoutePath(pathname: string): string {
  const trimmed = pathname.trim().toLowerCase().replace(/\/+$/, "");
  return trimmed || "/";
}

function isPathMatch(currentPath: string, url?: string): string | null {
  if (!url) return null;
  const targetPath = extractInternalPathname(url);
  if (!targetPath) return null;
  if (
    currentPath === targetPath ||
    currentPath.startsWith(`${targetPath}/`)
  ) {
    return targetPath;
  }
  return null;
}

export interface NavMainCategoryItem {
  id?: string;
  title: string;
  url?: string;
  icon: React.ReactNode;
  items?: {
    id?: string;
    title: string;
    url: string;
    target: string;
    icon: React.ReactNode;
  }[];
}

export function NavMain({ items }: { items: NavMainCategoryItem[] }) {
  const pathname = usePathname();
  const { locale, t } = useLocale();
  const currentPath = React.useMemo(
    () => normalizeRoutePath(pathname),
    [pathname]
  );

  // Pick only the single longest matching route so parent & child don't both highlight.
  const bestActiveKey = React.useMemo(() => {
    let bestKey: string | null = null;
    let bestLen = -1;

    for (const cat of items) {
      const catMatch = isPathMatch(currentPath, cat.url);
      if (catMatch && catMatch.length > bestLen) {
        bestLen = catMatch.length;
        bestKey = `cat:${cat.id ?? cat.title}`;
      }
      for (const sub of cat.items ?? []) {
        const subMatch = isPathMatch(currentPath, sub.url);
        if (subMatch && subMatch.length > bestLen) {
          bestLen = subMatch.length;
          bestKey = `sub:${cat.id ?? cat.title}:${sub.id ?? sub.title}:${sub.url}`;
        }
      }
    }
    return bestKey;
  }, [items, currentPath]);

  const settingsActive = isPathMatch(currentPath, "/settings") !== null;

  return (
    <SidebarGroup>
      <SidebarGroupLabel>{t("nav.platform")}</SidebarGroupLabel>
      <SidebarGroupAction
        render={<Link href="/settings" />}
        title={t("nav.navbarSettings")}
        aria-label={t("nav.navbarSettings")}
        aria-current={settingsActive ? "page" : undefined}
        className={
          settingsActive
            ? "bg-sidebar-accent text-sidebar-accent-foreground"
            : undefined
        }
      >
        <SettingsIcon />
      </SidebarGroupAction>
      <SidebarMenu>
        {items.map((item) => {
          const catTitle = item.id
            ? resolveNavLabel(item.id, item.title, locale)
            : item.title;
          const hasSubItems = Boolean(item.items && item.items.length > 0);
          const catKey = `cat:${item.id ?? item.title}`;
          const hasActiveSub =
            item.items?.some(
              (sub) =>
                bestActiveKey ===
                `sub:${item.id ?? item.title}:${sub.id ?? sub.title}:${sub.url}`
            ) ?? false;
          const isCatActive = bestActiveKey === catKey || hasActiveSub;
          const isCatPage = bestActiveKey === catKey;

          const safeCatUrl =
            item.url && isSafeNavUrl(item.url) ? item.url : null;

          return (
            <Collapsible
              key={item.id ?? item.title}
              defaultOpen={true}
              render={<SidebarMenuItem />}
            >
              {hasSubItems ? (
                <SidebarMenuButton
                  tooltip={catTitle}
                  isActive={isCatActive}
                  aria-current={isCatPage ? "page" : undefined}
                  render={<CollapsibleTrigger />}
                >
                  {item.icon}
                  <span>{catTitle}</span>
                </SidebarMenuButton>
              ) : safeCatUrl ? (
                <SidebarMenuButton
                  tooltip={catTitle}
                  isActive={isCatActive}
                  aria-current={isCatPage ? "page" : undefined}
                  render={<Link href={safeCatUrl} />}
                >
                  {item.icon}
                  <span>{catTitle}</span>
                </SidebarMenuButton>
              ) : (
                <SidebarMenuButton
                  tooltip={catTitle}
                  isActive={isCatActive}
                >
                  {item.icon}
                  <span>{catTitle}</span>
                </SidebarMenuButton>
              )}
              {hasSubItems && item.items ? (
                <>
                  <SidebarMenuAction
                    render={<CollapsibleTrigger />}
                    aria-label={t("nav.toggleItem", { title: catTitle })}
                    className="aria-expanded:rotate-90"
                  >
                    <ChevronRightIcon />
                    <span className="sr-only">
                      {t("nav.toggleItem", { title: catTitle })}
                    </span>
                  </SidebarMenuAction>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {item.items.map((subItem) => {
                        if (!isSafeNavUrl(subItem.url)) {
                          return null;
                        }
                        const subTitle = subItem.id
                          ? resolveNavLabel(subItem.id, subItem.title, locale)
                          : subItem.title;
                        const subKey = `sub:${item.id ?? item.title}:${subItem.id ?? subItem.title}:${subItem.url}`;
                        const isSubActive = bestActiveKey === subKey;
                        const isHttpUrl =
                          subItem.url.startsWith("http://") ||
                          subItem.url.startsWith("https://");
                        const opensNewTab = subItem.target === "_blank";

                        return (
                          <SidebarMenuSubItem
                            key={subItem.id ?? subItem.title}
                            className="relative"
                          >
                            {isSubActive ? (
                              <motion.span
                                layoutId="sidebar-active-pill"
                                aria-hidden="true"
                                transition={{ duration: 0.22, ease: EASE_OUT }}
                                className="pointer-events-none absolute top-1 bottom-1 -left-2.5 w-0.5 rounded-full bg-primary"
                              />
                            ) : null}
                            <SidebarMenuSubButton
                              isActive={isSubActive}
                              aria-current={isSubActive ? "page" : undefined}
                              render={
                                isHttpUrl || opensNewTab ? (
                                  <a
                                    href={subItem.url}
                                    target={opensNewTab ? "_blank" : undefined}
                                    rel="noopener noreferrer"
                                  />
                                ) : (
                                  <Link href={subItem.url} />
                                )
                              }
                            >
                              {subItem.icon}
                              <span>{subTitle}</span>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        );
                      })}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </>
              ) : null}
            </Collapsible>
          );
        })}
      </SidebarMenu>
    </SidebarGroup>
  );
}

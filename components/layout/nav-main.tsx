"use client";

import type * as React from "react";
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
import { isSafeNavUrl } from "@/features/navbar/types";

function isPathActive(pathname: string, url?: string) {
  if (!url) return false;
  return pathname === url || pathname.startsWith(`${url}/`);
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

  return (
    <SidebarGroup>
      <SidebarGroupLabel>Platform</SidebarGroupLabel>
      <SidebarGroupAction
        render={<Link href="/settings" />}
        title="Navbar Settings"
        aria-label="Navbar Settings"
        aria-current={isPathActive(pathname, "/settings") ? "page" : undefined}
        className={
          isPathActive(pathname, "/settings")
            ? "bg-sidebar-accent text-sidebar-accent-foreground"
            : undefined
        }
      >
        <SettingsIcon />
      </SidebarGroupAction>
      <SidebarMenu>
        {items.map((item) => {
          const isSubItemActive = (url: string) => isPathActive(pathname, url);
          const isItemActive =
            isPathActive(pathname, item.url) ||
            item.items?.some((subItem) => isSubItemActive(subItem.url)) ===
              true;

          return (
            <Collapsible
              key={item.id ?? item.title}
              defaultOpen={true}
              render={<SidebarMenuItem />}
            >
              <SidebarMenuButton
                tooltip={item.title}
                isActive={isItemActive}
                aria-current={
                  isPathActive(pathname, item.url) ? "page" : undefined
                }
                render={<CollapsibleTrigger />}
              >
                {item.icon}
                <span>{item.title}</span>
              </SidebarMenuButton>
              {item.items?.length ? (
                <>
                  <SidebarMenuAction
                    render={<CollapsibleTrigger />}
                    aria-label={`Toggle ${item.title}`}
                    className="aria-expanded:rotate-90"
                  >
                    <ChevronRightIcon />
                    <span className="sr-only">Toggle {item.title}</span>
                  </SidebarMenuAction>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {item.items.map((subItem) => {
                        if (!isSafeNavUrl(subItem.url)) {
                          return null;
                        }
                        const isSubActive = isSubItemActive(subItem.url);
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
                              <span>{subItem.title}</span>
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

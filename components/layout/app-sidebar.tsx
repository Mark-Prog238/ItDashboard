"use client";

import * as React from "react";
import Link from "next/link";
import { NavMain } from "./nav-main";
import { NavUser, type NavUserProfile } from "./nav-user";
import { BrandLogo } from "./brand-logo";
import { ThemeToggle } from "./theme-toggle";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import type { NavbarConfig } from "@/features/navbar/types";
import { useNavbarStore } from "@/features/navbar/stores/use-navbar-store";
import { NavIcon } from "@/features/navbar/icon-registry";

export interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
  initialConfig?: NavbarConfig;
  user?: NavUserProfile | null;
}

export function AppSidebar({
  initialConfig,
  user,
  ...props
}: AppSidebarProps) {
  const storeConfig = useNavbarStore((state) => state.config);
  const hydrated = useNavbarStore((state) => state.hydrated);
  const hydrate = useNavbarStore((state) => state.hydrate);

  React.useEffect(() => {
    if (initialConfig) {
      hydrate(initialConfig);
    }
  }, [initialConfig, hydrate]);

  const activeConfig = hydrated ? storeConfig : (initialConfig ?? storeConfig);

  const navItems = React.useMemo(
    () =>
      activeConfig.categories
        .filter((cat) => !cat.hidden)
        .map((cat) => ({
          id: cat.id,
          title: cat.title,
          icon: <NavIcon name={cat.icon} />,
          items: cat.items
            .filter((item) => !item.hidden)
            .map((item) => ({
              id: item.id,
              title: item.title,
              url: item.url,
              target: item.target,
              icon: <NavIcon name={item.icon} />,
            })),
        })),
    [activeConfig]
  );

  return (
    <Sidebar {...props}>
      <SidebarHeader>
        <div className="flex items-center justify-between gap-1">
          <SidebarMenu className="min-w-0 flex-1">
            <SidebarMenuItem>
              <SidebarMenuButton
                size="lg"
                render={
                  <Link href="/dashboard" aria-label="Butan Plin Dashboard" />
                }
              >
                <BrandLogo showSubtitle={true} subtitle="Dashboard" />
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
          <ThemeToggle />
        </div>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={navItems} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={user} />
      </SidebarFooter>
    </Sidebar>
  );
}

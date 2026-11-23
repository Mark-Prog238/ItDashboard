import * as React from "react";
import {
    getCachedSession,
    getCachedUserGroups,
} from "@/features/auth/functions/auth-ldap-helper";
import {
    buildDefaultNavbarForUser,
    sanitizeNavbarForUser,
} from "@/features/navbar/nav-catalog";
import { getUserNavbarConfig } from "@/features/navbar/queries/navbar-queries";
import { AppSidebar } from "./app-sidebar";

export async function AppSidebarLoader() {
    const session = await getCachedSession();
    const userId = session?.user?.id;

    const [savedConfig, groups] = userId
        ? await Promise.all([
              getUserNavbarConfig(userId),
              getCachedUserGroups(userId),
          ])
        : [null, null];

    const initialConfig = savedConfig
        ? sanitizeNavbarForUser(savedConfig, groups)
        : buildDefaultNavbarForUser(groups);

    const user = session?.user
        ? {
              name: session.user.name,
              email: session.user.email,
              image: session.user.image,
          }
        : null;

    const sidebarProps: React.ComponentProps<typeof AppSidebar> & {
        user?: typeof user;
    } = {
        initialConfig,
        user,
    };

    return <AppSidebar {...sidebarProps} />;
}

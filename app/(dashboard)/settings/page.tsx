import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import {
    getCachedSession,
    getCachedUserGroups,
} from "@/features/auth/functions/auth-ldap-helper";
import { NavbarSettingsEditor } from "@/features/navbar/components/navbar-settings-editor";
import { LanguageSettingsCard } from "@/features/settings/components/language-settings-card";
import {
    buildDefaultNavbarForUser,
    getAuthorizedCatalogForUser,
    sanitizeNavbarForUser,
} from "@/features/navbar/nav-catalog";
import { getUserNavbarConfig } from "@/features/navbar/queries/navbar-queries";
import { getServerLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n/translate";

async function SettingsContent() {
    const [session, locale] = await Promise.all([
        getCachedSession(),
        getServerLocale(),
    ]);

    if (!session?.user?.id) {
        redirect("/");
    }

    const t = createTranslator(locale);

    const [savedConfig, groups] = await Promise.all([
        getUserNavbarConfig(session.user.id),
        getCachedUserGroups(session.user.id),
    ]);

    const initialConfig = savedConfig
        ? sanitizeNavbarForUser(savedConfig, groups)
        : buildDefaultNavbarForUser(groups);
    const authorizedCatalog = getAuthorizedCatalogForUser(groups);

    return (
        <div className="space-y-6">
            <PageHeader
                eyebrow={t("settings.eyebrow")}
                title={t("settings.pageTitle")}
                description={t("settings.navSectionDescription")}
            />
            <LanguageSettingsCard />
            <NavbarSettingsEditor
                initialConfig={initialConfig}
                isCustomizedInitial={savedConfig !== null}
                authorizedCatalog={authorizedCatalog}
            />
        </div>
    );
}

function SettingsSkeleton() {
    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-2">
                    <Skeleton className="h-7 w-48" />
                    <Skeleton className="h-4 w-80 max-w-full" />
                </div>
                <div className="flex gap-2">
                    <Skeleton className="h-9 w-32" />
                    <Skeleton className="h-9 w-32" />
                </div>
            </div>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
                <div className="space-y-4">
                    <Skeleton className="h-44 w-full rounded-xl" />
                    <Skeleton className="h-44 w-full rounded-xl" />
                </div>
                <Skeleton className="h-80 w-full rounded-xl" />
            </div>
        </div>
    );
}

export default function SettingsPage() {
    return (
        <div className="flex-1 w-full space-y-6 p-4 md:p-6">
            <Suspense fallback={<SettingsSkeleton />}>
                <SettingsContent />
            </Suspense>
        </div>
    );
}

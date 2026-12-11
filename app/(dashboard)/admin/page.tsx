import { Suspense } from "react";
import Link from "next/link";
import {
    Activity,
    Archive,
    ClipboardList,
    Server,
    ShieldAlert,
    ShieldCheck,
} from "lucide-react";
import { ChartCard } from "@/components/charts/chart-card";
import { ChartArea, ChartBar } from "@/components/charts/charts";
import { KpiCard, KpiGrid } from "@/components/dashboard/kpi-card";
import { PageHeader } from "@/components/layout/page-header";
import { UnauthorizedState } from "@/components/layout/unauthorized-state";
import {
    FadeIn,
    Stagger,
    StaggerItem,
} from "@/components/motion/motion-primitives";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminOperationsPanel } from "@/features/admin-logs/components/admin-operations-panel";
import { getAdminAuditStats } from "@/features/admin-logs/queries/admin-stats-queries";
import {
    hasGroupsPermission,
    requireAuthorized,
} from "@/features/auth/functions/auth-ldap-helper";
import { HypervInventoryView } from "@/features/hyperv/components/hyperv-inventory-view";
import { getHypervInventory } from "@/features/hyperv/queries/hyperv-queries";
import { getServerLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n/translate";

async function AdminOverviewContent() {
    const [auth, locale] = await Promise.all([
        requireAuthorized(
            "ADMIN_LOGS_VIEW",
            "admin.overview.view",
            "admin_dashboard"
        ),
        getServerLocale(),
    ]);
    const t = createTranslator(locale);

    if (!auth.ok) {
        return <UnauthorizedState />;
    }

    const canViewHyperv = hasGroupsPermission("HYPERV_VIEW", auth.groups);
    const canCreateHyperv =
        canViewHyperv && hasGroupsPermission("HYPERV_CREATE", auth.groups);
    const canEditHyperv =
        canViewHyperv && hasGroupsPermission("HYPERV_EDIT", auth.groups);

    const [stats, hypervData] = await Promise.all([
        getAdminAuditStats(14),
        canViewHyperv ? getHypervInventory() : Promise.resolve(null),
    ]);
    const alerts7d = stats.deniedLast7d + stats.failureOrErrorLast7d;

    const localizedStatusBreakdown = stats.statusBreakdown.map((item) => ({
        ...item,
        label: t(`auditLogs.statuses.${item.status}`),
    }));
    const localizedTopActions = stats.topActions.map((item) => ({
        ...item,
        action:
            item.action === "No events recorded"
                ? t("auditLogs.noEventsRecorded")
                : item.action,
    }));

    return (
        <div className="space-y-6">
            <PageHeader
                eyebrow={t("admin.eyebrow")}
                title={t("admin.overviewTitle")}
                description={t("admin.overviewDesc")}
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        {canViewHyperv && (
                            <Link
                                href="/infrastructure/hyperv"
                                className={buttonVariants({ variant: "outline" })}
                            >
                                <Server
                                    aria-hidden="true"
                                    className="size-4"
                                />
                                {t("nav.items.admin-servers")}
                            </Link>
                        )}
                        <Link
                            href="/admin/logs"
                            className={buttonVariants({ variant: "default" })}
                        >
                            <ClipboardList
                                aria-hidden="true"
                                className="size-4"
                            />
                            {t("nav.items.admin-logs")}
                        </Link>
                    </div>
                }
            />

            <Stagger>
                <KpiGrid>
                    <StaggerItem>
                        <KpiCard
                            title={t("admin.kpiAuditTotal")}
                            value={stats.totalActive}
                            description={t("admin.kpiAuditTotalDesc")}
                            icon={<ShieldCheck />}
                            tone="brand"
                        />
                    </StaggerItem>
                    <StaggerItem>
                        <KpiCard
                            title={t("auditLogs.statuses.success")}
                            value={`${stats.successRate}%`}
                            description={`${stats.last24hCount} / 24h`}
                            icon={<Activity />}
                            tone="success"
                        />
                    </StaggerItem>
                    <StaggerItem>
                        <KpiCard
                            title={t("admin.kpiDenied7d")}
                            value={alerts7d}
                            description={t("admin.kpiDenied7dDesc")}
                            icon={<ShieldAlert />}
                            tone={alerts7d > 0 ? "warning" : "default"}
                        />
                    </StaggerItem>
                    <StaggerItem>
                        <KpiCard
                            title={t("admin.kpiArchiveTotal")}
                            value={stats.totalArchived}
                            description={`${t("admin.kpiArchiveTotalDesc")} (${stats.retentionDays}d)`}
                            icon={<Archive />}
                            tone="default"
                        />
                    </StaggerItem>
                </KpiGrid>
            </Stagger>

            <FadeIn delay={0.06}>
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <ChartCard
                        title={t("auditLogs.chartTrendTitle")}
                        description={t("auditLogs.chartTrendDesc")}
                    >
                        <ChartArea
                            data={stats.dailySeries}
                            categoryKey="label"
                            stacked
                            series={[
                                {
                                    key: "success",
                                    label: t("auditLogs.statuses.success"),
                                    color: "var(--chart-2)",
                                },
                                {
                                    key: "denied",
                                    label: t("auditLogs.statuses.denied"),
                                    color: "var(--chart-1)",
                                },
                                {
                                    key: "failure",
                                    label: `${t("auditLogs.statuses.failure")} / ${t("auditLogs.statuses.error")}`,
                                    color: "var(--chart-4)",
                                },
                            ]}
                        />
                    </ChartCard>

                    <ChartCard
                        title={t("admin.chartStatusTitle")}
                        description={t("admin.chartStatusDesc")}
                    >
                        <ChartBar
                            data={localizedStatusBreakdown}
                            categoryKey="label"
                            series={[
                                {
                                    key: "count",
                                    label: t("admin.kpiAuditTotal"),
                                    color: "var(--chart-1)",
                                },
                            ]}
                        />
                    </ChartCard>
                </div>
            </FadeIn>

            <FadeIn delay={0.1}>
                <ChartCard
                    title={t("admin.chartActionsTitle")}
                    description={t("admin.chartActionsDesc")}
                >
                    <ChartBar
                        data={localizedTopActions}
                        categoryKey="action"
                        layout="vertical"
                        height={220}
                        series={[
                            {
                                key: "count",
                                label: t("admin.kpiAuditTotal"),
                                color: "var(--chart-2)",
                            },
                        ]}
                    />
                </ChartCard>
            </FadeIn>

            <FadeIn delay={0.14}>
                <AdminOperationsPanel
                    defaultRetentionDays={stats.retentionDays}
                    totalArchived={stats.totalArchived}
                />
            </FadeIn>

            {canViewHyperv && hypervData && (
                <FadeIn delay={0.18}>
                    <section className="space-y-3 pt-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h2 className="text-base font-semibold tracking-tight">
                                    {t("admin.hypervSectionTitle")}
                                </h2>
                                <p className="text-xs text-muted-foreground">
                                    {t("admin.hypervSectionDesc")}
                                </p>
                            </div>
                        </div>
                        <HypervInventoryView
                            data={hypervData}
                            canCreate={canCreateHyperv}
                            canEdit={canEditHyperv}
                        />
                    </section>
                </FadeIn>
            )}
        </div>
    );
}

function AdminOverviewSkeleton() {
    return (
        <div className="space-y-6">
            <div className="space-y-2">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-8 w-72 max-w-full" />
                <Skeleton className="h-4 w-96 max-w-full" />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Skeleton className="h-28 rounded-xl" />
                <Skeleton className="h-28 rounded-xl" />
                <Skeleton className="h-28 rounded-xl" />
                <Skeleton className="h-28 rounded-xl" />
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Skeleton className="h-72 rounded-xl" />
                <Skeleton className="h-72 rounded-xl" />
            </div>
        </div>
    );
}

export default function AdminOverviewPage() {
    return (
        <div className="flex-1 w-full space-y-6 p-4 md:p-6">
            <Suspense fallback={<AdminOverviewSkeleton />}>
                <AdminOverviewContent />
            </Suspense>
        </div>
    );
}

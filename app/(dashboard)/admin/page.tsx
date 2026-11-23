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

async function AdminOverviewContent() {
    const auth = await requireAuthorized(
        "ADMIN_LOGS_VIEW",
        "admin.overview.view",
        "admin_dashboard"
    );
    if (!auth.ok) {
        return <UnauthorizedState />;
    }

    const [stats, hypervData] = await Promise.all([
        getAdminAuditStats(14),
        getHypervInventory(),
    ]);
    const alerts7d = stats.deniedLast7d + stats.failureOrErrorLast7d;
    const canCreateHyperv =
        hasGroupsPermission("HYPERV_CREATE", auth.groups) ||
        hasGroupsPermission("ADMIN_LOGS_VIEW", auth.groups);
    const canEditHyperv =
        hasGroupsPermission("HYPERV_EDIT", auth.groups) ||
        hasGroupsPermission("ADMIN_LOGS_VIEW", auth.groups);

    return (
        <div className="space-y-6">
            <PageHeader
                eyebrow="Administration"
                title="Admin, Servers & Security Audit Overview"
                description="Manage physical servers and virtual machines (VPS/VMs), audit trail telemetry, cache invalidation controls, retention archival, and read-only JSON database snapshots."
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <Link
                            href="/infrastructure/hyperv"
                            className={buttonVariants({ variant: "outline" })}
                        >
                            <Server
                                aria-hidden="true"
                                className="size-4"
                            />
                            Full Servers &amp; VMs Page
                        </Link>
                        <Link
                            href="/admin/logs"
                            className={buttonVariants({ variant: "default" })}
                        >
                            <ClipboardList
                                aria-hidden="true"
                                className="size-4"
                            />
                            View Audit Logs
                        </Link>
                    </div>
                }
            />

            <Stagger>
                <KpiGrid>
                    <StaggerItem>
                        <KpiCard
                            title="Active Audit Events"
                            value={stats.totalActive}
                            description={`Success rate: ${stats.successRate}%`}
                            icon={<ShieldCheck />}
                            tone="brand"
                        />
                    </StaggerItem>
                    <StaggerItem>
                        <KpiCard
                            title="Activity (Last 24h)"
                            value={stats.last24hCount}
                            description="Authenticated actions & mutations"
                            icon={<Activity />}
                            tone="success"
                        />
                    </StaggerItem>
                    <StaggerItem>
                        <KpiCard
                            title="Denied & Failures (7d)"
                            value={alerts7d}
                            description={`${stats.deniedLast7d} denied · ${stats.failureOrErrorLast7d} failures`}
                            icon={<ShieldAlert />}
                            tone={alerts7d > 0 ? "warning" : "default"}
                        />
                    </StaggerItem>
                    <StaggerItem>
                        <KpiCard
                            title="Archived Audit Logs"
                            value={stats.totalArchived}
                            description={`Retention policy: ${stats.retentionDays} days`}
                            icon={<Archive />}
                            tone="default"
                        />
                    </StaggerItem>
                </KpiGrid>
            </Stagger>

            <FadeIn delay={0.06}>
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <ChartCard
                        title="Audit Events Over Time (14 Days)"
                        description="Daily UTC breakdown of successful, denied, and failed operations"
                    >
                        <ChartArea
                            data={stats.dailySeries}
                            categoryKey="label"
                            stacked
                            series={[
                                {
                                    key: "success",
                                    label: "Success",
                                    color: "var(--chart-2)",
                                },
                                {
                                    key: "denied",
                                    label: "Denied",
                                    color: "var(--chart-1)",
                                },
                                {
                                    key: "failure",
                                    label: "Failure / Error",
                                    color: "var(--chart-4)",
                                },
                            ]}
                        />
                    </ChartCard>

                    <ChartCard
                        title="Audit Status Distribution"
                        description="Cumulative events grouped by outcome status"
                    >
                        <ChartBar
                            data={stats.statusBreakdown}
                            categoryKey="label"
                            series={[
                                {
                                    key: "count",
                                    label: "Events",
                                    color: "var(--chart-1)",
                                },
                            ]}
                        />
                    </ChartCard>
                </div>
            </FadeIn>

            <FadeIn delay={0.1}>
                <ChartCard
                    title="Top Audited Actions"
                    description="Most frequent security and operational actions in active audit logs"
                >
                    <ChartBar
                        data={stats.topActions}
                        categoryKey="action"
                        layout="vertical"
                        height={220}
                        series={[
                            {
                                key: "count",
                                label: "Occurrences",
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

            <FadeIn delay={0.18}>
                <section className="space-y-3 pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h2 className="text-base font-semibold tracking-tight">
                                Servers &amp; Virtual Machines (VPS / Hyper-V) Management
                            </h2>
                            <p className="text-xs text-muted-foreground">
                                Register physical servers (hosts) and assign virtual machines / VPS instances on them with IP, OS, role, vCPU, and RAM.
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

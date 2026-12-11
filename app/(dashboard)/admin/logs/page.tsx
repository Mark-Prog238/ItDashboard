import { Suspense } from "react";
import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { ChartCard } from "@/components/charts/chart-card";
import { ChartArea, ChartBar } from "@/components/charts/charts";
import { PageHeader } from "@/components/layout/page-header";
import { UnauthorizedState } from "@/components/layout/unauthorized-state";
import { FadeIn } from "@/components/motion/motion-primitives";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AuditLogsViewer } from "@/features/admin-logs/components/audit-logs-viewer";
import { getAdminAuditStats } from "@/features/admin-logs/queries/admin-stats-queries";
import { parseAuditLogSearchParams } from "@/features/admin-logs/types";
import { requireAuthorized } from "@/features/auth/functions/auth-ldap-helper";
import { getAuditLogs, type AuditLogPageResult } from "@/lib/audit";
import { getServerLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n/translate";

interface AdminLogsPageProps {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function AdminLogsContent({ searchParams }: AdminLogsPageProps) {
    const [auth, locale] = await Promise.all([
        requireAuthorized(
            "ADMIN_LOGS_VIEW",
            "admin.logs.view",
            "audit_logs"
        ),
        getServerLocale(),
    ]);
    const t = createTranslator(locale);

    if (!auth.ok) {
        return <UnauthorizedState />;
    }

    const rawParams = await searchParams;
    const filters = parseAuditLogSearchParams(rawParams);

    const [pageData, stats]: [
        AuditLogPageResult,
        Awaited<ReturnType<typeof getAdminAuditStats>>,
    ] = await Promise.all([
        filters.invertedDateRange
            ? Promise.resolve({
                  rows: [],
                  total: 0,
                  page: filters.page,
                  pageSize: filters.pageSize,
                  distinctActions: [],
              })
            : getAuditLogs({
                  search: filters.search || undefined,
                  user: filters.user || undefined,
                  action:
                      filters.action !== "all" ? filters.action : undefined,
                  status:
                      filters.status !== "all" ? filters.status : undefined,
                  dateFrom: filters.dateFrom,
                  dateTo: filters.dateTo,
                  page: filters.page,
                  pageSize: filters.pageSize,
              }),
        getAdminAuditStats(14),
    ]);

    const localizedStatusBreakdown = stats.statusBreakdown.map((item) => ({
        ...item,
        label: t(`auditLogs.statuses.${item.status}`),
    }));

    return (
        <div className="space-y-6">
            <PageHeader
                eyebrow={t("auditLogs.eyebrow")}
                title={t("auditLogs.pageTitle")}
                description={t("auditLogs.pageDesc")}
                actions={
                    <Link
                        href="/admin"
                        className={buttonVariants({ variant: "outline" })}
                    >
                        <SlidersHorizontal
                            aria-hidden="true"
                            className="size-4"
                        />
                        {t("nav.items.admin-overview")}
                    </Link>
                }
            />

            <FadeIn>
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <ChartCard
                        title={t("auditLogs.chartTrendTitle")}
                        description={t("auditLogs.chartTrendDesc")}
                    >
                        <ChartArea
                            data={stats.dailySeries}
                            categoryKey="label"
                            height={180}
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
                        title={t("auditLogs.chartStatusTitle")}
                        description={t("auditLogs.chartStatusDesc")}
                    >
                        <ChartBar
                            data={localizedStatusBreakdown}
                            categoryKey="label"
                            height={180}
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

            <FadeIn delay={0.05}>
                <AuditLogsViewer
                    rows={pageData.rows}
                    total={pageData.total}
                    page={pageData.page}
                    pageSize={pageData.pageSize}
                    distinctActions={pageData.distinctActions}
                    filters={filters}
                />
            </FadeIn>
        </div>
    );
}

function AdminLogsSkeleton() {
    return (
        <div className="space-y-6">
            <div className="space-y-2">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-8 w-72 max-w-full" />
                <Skeleton className="h-4 w-96 max-w-full" />
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Skeleton className="h-56 rounded-xl" />
                <Skeleton className="h-56 rounded-xl" />
            </div>
            <Skeleton className="h-36 rounded-xl" />
            <Skeleton className="h-96 rounded-xl" />
        </div>
    );
}

export default function AdminLogsPage({ searchParams }: AdminLogsPageProps) {
    return (
        <div className="flex-1 w-full space-y-6 p-4 md:p-6">
            <Suspense fallback={<AdminLogsSkeleton />}>
                <AdminLogsContent searchParams={searchParams} />
            </Suspense>
        </div>
    );
}

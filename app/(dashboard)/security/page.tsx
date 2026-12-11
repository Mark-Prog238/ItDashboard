import { Suspense } from "react";
import Link from "next/link";
import {
  ActivityIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  FlameIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { KpiCard, KpiGrid } from "@/components/dashboard/kpi-card";
import { PageHeader } from "@/components/layout/page-header";
import { UnauthorizedState } from "@/components/layout/unauthorized-state";
import {
  FadeIn,
  MotionProvider,
  Stagger,
  StaggerItem,
} from "@/components/motion/motion-primitives";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getCachedSession,
  getCachedUserGroups,
  hasGroupsPermission,
  requireAuthorized,
} from "@/features/auth/functions/auth-ldap-helper";
import { AdvisoriesCharts } from "@/features/security-advisories/components/advisories-charts";
import { getSecurityAdvisories } from "@/features/security-advisories/queries/advisories-queries";
import { ServiceStatusCharts } from "@/features/service-status/components/service-status-charts";
import { getServerLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n/translate";
import { getServicesStatus } from "@/features/service-status/queries/status-queries";

function SecurityOverviewSkeleton() {
  return (
    <div className="space-y-6">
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

async function SecurityCategoryContent() {
  const [session, locale] = await Promise.all([
    getCachedSession(),
    getServerLocale(),
  ]);
  const t = createTranslator(locale);
  const groups = session?.user?.id
    ? (await getCachedUserGroups(session.user.id)) ?? []
    : [];

  const canAdvisories = hasGroupsPermission("SECURITY_ADVISORIES_VIEW", groups);
  const canStatus = hasGroupsPermission("SERVICES_STATUS_VIEW", groups);

  if (!canAdvisories && !canStatus) {
    await requireAuthorized(
      "SECURITY_ADVISORIES_VIEW",
      "security_category_view",
      "security_dashboard"
    );
    return (
      <UnauthorizedState
        title={t("common.accessRestricted")}
        description={t("common.accessRestrictedDescription")}
      />
    );
  }

  const [advisoriesData, statusData] = await Promise.all([
    canAdvisories ? getSecurityAdvisories() : Promise.resolve(null),
    canStatus ? getServicesStatus() : Promise.resolve(null),
  ]);

  const serviceIssuesCount = statusData
    ? statusData.summary.outage +
      statusData.summary.degraded +
      statusData.summary.unknown
    : 0;

  return (
    <MotionProvider>
      <div className="space-y-6">
        <PageHeader
          eyebrow={t("security.eyebrow")}
          title={t("security.overviewTitle")}
          description={t("security.overviewDesc")}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {canAdvisories ? (
                <Link
                  href="/security/advisories"
                  className={buttonVariants({
                    variant: "default",
                    size: "default",
                  })}
                >
                  <ShieldAlertIcon className="size-4" />
                  {t("security.viewAllAdvisories")}
                </Link>
              ) : null}
              {canStatus ? (
                <Link
                  href="/status"
                  className={buttonVariants({
                    variant: "outline",
                    size: "default",
                  })}
                >
                  <ActivityIcon className="size-4" />
                  {t("security.viewAllServices")}
                </Link>
              ) : null}
            </div>
          }
        />

        <Stagger>
          <KpiGrid>
            {advisoriesData ? (
              <>
                <StaggerItem>
                  <KpiCard
                    title={t("security.kpiTotalAdvisories")}
                    value={advisoriesData.summary.total}
                    description={t("security.kpiTotalAdvisoriesDesc", {
                      critical: advisoriesData.summary.critical,
                      high: advisoriesData.summary.high,
                    })}
                    icon={<ShieldCheckIcon />}
                    tone="default"
                  />
                </StaggerItem>
                <StaggerItem>
                  <KpiCard
                    title={t("security.kpiKev")}
                    value={advisoriesData.summary.kevCount}
                    description={t("security.kpiKevDesc")}
                    icon={<FlameIcon />}
                    tone={
                      advisoriesData.summary.kevCount > 0 ? "danger" : "success"
                    }
                  />
                </StaggerItem>
              </>
            ) : null}

            {statusData ? (
              <>
                <StaggerItem>
                  <KpiCard
                    title={t("security.kpiCloudServices")}
                    value={`${statusData.summary.operational} / ${statusData.summary.total}`}
                    description={
                      serviceIssuesCount > 0
                        ? t("security.kpiCloudDescIssues", {
                            count: serviceIssuesCount,
                          })
                        : t("security.kpiCloudDescOk")
                    }
                    icon={<CheckCircle2Icon />}
                    tone={
                      statusData.summary.outage > 0
                        ? "danger"
                        : serviceIssuesCount > 0
                          ? "warning"
                          : "success"
                    }
                  />
                </StaggerItem>
                <StaggerItem>
                  <KpiCard
                    title={t("status.kpiIncidents")}
                    value={statusData.summary.activeIncidents}
                    description={t("status.kpiIncidentsDesc")}
                    icon={<ActivityIcon />}
                    tone={
                      statusData.summary.activeIncidents > 0
                        ? "danger"
                        : "success"
                    }
                  />
                </StaggerItem>
              </>
            ) : null}
          </KpiGrid>
        </Stagger>

        {advisoriesData ? (
          <FadeIn delay={0.05} className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">
                {t("security.latestAdvisoriesTitle")}
              </h2>
              <Link
                href="/security/advisories"
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                {t("security.viewAllAdvisories")}
                <ArrowRightIcon className="size-3.5" />
              </Link>
            </div>
            <AdvisoriesCharts
              advisories={advisoriesData.advisories}
              summary={advisoriesData.summary}
            />
          </FadeIn>
        ) : null}

        {statusData ? (
          <FadeIn delay={0.1} className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">
                {t("security.serviceMonitorTitle")}
              </h2>
              <Link
                href="/status"
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                {t("security.viewAllServices")}
                <ArrowRightIcon className="size-3.5" />
              </Link>
            </div>
            <ServiceStatusCharts
              services={statusData.services}
              summary={statusData.summary}
            />
          </FadeIn>
        ) : null}
      </div>
    </MotionProvider>
  );
}

export default function SecurityCategoryPage() {
  return (
    <div className="flex-1 w-full space-y-6 p-4 md:p-6">
      <Suspense fallback={<SecurityOverviewSkeleton />}>
        <SecurityCategoryContent />
      </Suspense>
    </div>
  );
}

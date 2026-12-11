import { Suspense } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileBadge,
  Smartphone,
  Users as UsersIcon,
} from "lucide-react";
import { ChartCard } from "@/components/charts/chart-card";
import { ChartBar, ChartDonut } from "@/components/charts/charts";
import { KpiCard, KpiGrid } from "@/components/dashboard/kpi-card";
import { PageHeader } from "@/components/layout/page-header";
import { UnauthorizedState } from "@/components/layout/unauthorized-state";
import {
  FadeIn,
  Stagger,
  StaggerItem,
} from "@/components/motion/motion-primitives";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getCachedSession,
  getCachedUserGroups,
  hasGroupsPermission,
} from "@/features/auth/functions/auth-ldap-helper";
import { getMobilePosSummary } from "@/features/pos-devices/queries/pos-summary";
import { getServerLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n/translate";

async function MobilePosOverviewContent() {
  const [session, locale] = await Promise.all([
    getCachedSession(),
    getServerLocale(),
  ]);
  const t = createTranslator(locale);
  const groups = session?.user?.id
    ? ((await getCachedUserGroups(session.user.id)) ?? [])
    : [];

  const canViewDevices = hasGroupsPermission("MOBILE_POS_DEVICES_VIEW", groups);
  const canViewUsers = hasGroupsPermission("MOBILE_POS_USERS_VIEW", groups);

  if (!canViewDevices && !canViewUsers) {
    return (
      <UnauthorizedState
        title={t("common.accessRestricted")}
        description={t("common.accessRestrictedDescription")}
      />
    );
  }

  const summary = await getMobilePosSummary({
    canViewDevices,
    canViewUsers,
    locale,
  });

  const onlinePercentage =
    summary.totalDevices > 0
      ? Math.round((summary.onlineDevices / summary.totalDevices) * 100)
      : 0;
  const vatPercentage =
    summary.totalUsers > 0
      ? Math.round((summary.usersWithVat / summary.totalUsers) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <FadeIn>
        <PageHeader
          eyebrow={t("mobilePos.eyebrow")}
          title={t("mobilePos.overviewTitle")}
          description={t("mobilePos.overviewDesc")}
          actions={
            <>
              {canViewDevices ? (
                <Button
                  variant="default"
                  size="sm"
                  render={<Link href="/mobilepos/devices" />}
                >
                  <Smartphone className="size-4" />
                  <span>{t("posDevices.pageTitle")}</span>
                  <ArrowRight className="size-3.5" />
                </Button>
              ) : null}
              {canViewUsers ? (
                <Button
                  variant={canViewDevices ? "outline" : "default"}
                  size="sm"
                  render={<Link href="/mobilepos/users" />}
                >
                  <UsersIcon className="size-4" />
                  <span>{t("posUsers.pageTitle")}</span>
                  <ArrowRight className="size-3.5" />
                </Button>
              ) : null}
            </>
          }
        />
      </FadeIn>

      <Stagger className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {canViewDevices ? (
          <>
            <StaggerItem>
              <KpiCard
                title={t("mobilePos.kpiTotalUnits")}
                value={summary.totalDevices}
                description={t("mobilePos.kpiTotalUnitsDesc")}
                icon={<Smartphone />}
                tone="brand"
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                title={t("mobilePos.kpiWithIp")}
                value={`${summary.onlineDevices} (${onlinePercentage}%)`}
                description={t("mobilePos.kpiWithIpDesc")}
                icon={<CheckCircle2 />}
                tone="success"
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                title={t("mobilePos.withoutIp")}
                value={summary.offlineDevices}
                description={t("mobilePos.kpiPremisesDesc")}
                icon={<AlertCircle />}
                tone={summary.offlineDevices > 0 ? "warning" : "default"}
              />
            </StaggerItem>
          </>
        ) : null}

        {canViewUsers ? (
          <>
            <StaggerItem>
              <KpiCard
                title={t("mobilePos.kpiOperators")}
                value={summary.totalUsers}
                description={`${summary.usersWithVat} ${t("mobilePos.withVat")} (${vatPercentage}%)`}
                icon={<UsersIcon />}
                tone="brand"
              />
            </StaggerItem>
            {!canViewDevices ? (
              <StaggerItem>
                <KpiCard
                  title={t("mobilePos.withVat")}
                  value={summary.usersWithVat}
                  description={`${summary.usersCompleteProfile} ${t("posUsers.completeProfiles")}`}
                  icon={<FileBadge />}
                  tone="success"
                />
              </StaggerItem>
            ) : null}
          </>
        ) : null}
      </Stagger>

      <FadeIn
        delay={0.08}
        className="grid grid-cols-1 gap-4 lg:grid-cols-2"
      >
        {canViewDevices ? (
          <>
            <ChartCard
              title={t("mobilePos.chartActivityTitle")}
              description={t("mobilePos.chartActivityDesc")}
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  render={<Link href="/mobilepos/devices" />}
                >
                  <span>{t("dashboard.viewDetails")}</span>
                  <ArrowRight className="size-3.5" />
                </Button>
              }
            >
              <ChartDonut
                height={240}
                centerLabel={t("mobilePos.unitsCount")}
                data={summary.deviceStatusSlices}
              />
            </ChartCard>

            <ChartCard
              title={t("mobilePos.chartPremiseTitle")}
              description={t("mobilePos.chartPremiseDesc")}
            >
              <ChartBar
                height={240}
                data={summary.premiseBreakdown}
                categoryKey="premise"
                stacked
                series={[
                  {
                    key: "online",
                    label: t("mobilePos.kpiWithIp"),
                    color: "var(--chart-2)",
                  },
                  {
                    key: "offline",
                    label: t("mobilePos.withoutIp"),
                    color: "var(--chart-1)",
                  },
                ]}
              />
            </ChartCard>
          </>
        ) : null}

        {canViewUsers ? (
          <ChartCard
            title={t("mobilePos.chartOperatorsTitle")}
            description={t("mobilePos.chartOperatorsDesc")}
            className={canViewDevices ? "lg:col-span-2" : undefined}
            action={
              <Button
                variant="ghost"
                size="sm"
                render={<Link href="/mobilepos/users" />}
              >
                <span>{t("dashboard.viewDetails")}</span>
                <ArrowRight className="size-3.5" />
              </Button>
            }
          >
            <ChartBar
              height={240}
              data={summary.operatorBreakdown}
              categoryKey="category"
              series={[
                {
                  key: "count",
                  label: t("mobilePos.operatorsCount"),
                  color: "var(--chart-1)",
                },
              ]}
            />
          </ChartCard>
        ) : null}
      </FadeIn>
    </div>
  );
}

function MobilePosOverviewSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <KpiGrid>
        <Skeleton className="h-32 rounded-xl" />
        <Skeleton className="h-32 rounded-xl" />
        <Skeleton className="h-32 rounded-xl" />
        <Skeleton className="h-32 rounded-xl" />
      </KpiGrid>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    </div>
  );
}

export default function MobilePosPage() {
  return (
    <div className="flex-1 w-full space-y-6 p-4 md:p-6">
      <Suspense fallback={<MobilePosOverviewSkeleton />}>
        <MobilePosOverviewContent />
      </Suspense>
    </div>
  );
}

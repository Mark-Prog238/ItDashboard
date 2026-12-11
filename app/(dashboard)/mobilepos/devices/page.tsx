import { Suspense } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Smartphone,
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
import DeviceTable from "@/features/pos-devices/components/pos-devices-table";
import { allDevicesData } from "@/features/pos-devices/queries/valkire-device-queries";
import { getServerT } from "@/lib/i18n/server";

const UNASSIGNED_KEY = "__unassigned__";

async function DevicesDashboard() {
  const [session, t] = await Promise.all([getCachedSession(), getServerT()]);
  const groups = session?.user?.id
    ? ((await getCachedUserGroups(session.user.id)) ?? [])
    : [];

  const canView = hasGroupsPermission("MOBILE_POS_DEVICES_VIEW", groups);
  if (!canView) {
    return (
      <UnauthorizedState
        title={t("common.accessRestricted")}
        description={t("common.accessRestrictedDescription")}
      />
    );
  }

  const canCreate = hasGroupsPermission("MOBILE_POS_DEVICES_CREATE", groups);
  const canEdit = hasGroupsPermission("MOBILE_POS_DEVICES_EDIT", groups);

  const allDevices = await allDevicesData();
  const totalUnits = allDevices.length;
  const onlineUnits = allDevices.filter((d) =>
    Boolean(d.PosCurrentIPV4 && String(d.PosCurrentIPV4).trim().length > 0)
  ).length;
  const fiscalizationOffline = Math.max(0, totalUnits - onlineUnits);

  const premiseMap = new Map<string, { online: number; offline: number }>();
  for (const d of allDevices) {
    const key =
      d.FiscBusinessPremiseID && String(d.FiscBusinessPremiseID).trim()
        ? String(d.FiscBusinessPremiseID).trim()
        : UNASSIGNED_KEY;
    const isOnline = Boolean(
      d.PosCurrentIPV4 && String(d.PosCurrentIPV4).trim().length > 0
    );
    const prev = premiseMap.get(key) ?? { online: 0, offline: 0 };
    if (isOnline) {
      prev.online += 1;
    } else {
      prev.offline += 1;
    }
    premiseMap.set(key, prev);
  }

  const distinctPremises = Math.max(
    0,
    premiseMap.size - (premiseMap.has(UNASSIGNED_KEY) ? 1 : 0)
  );

  const premiseChartData =
    premiseMap.size > 0
      ? Array.from(premiseMap.entries())
          .map(([premise, c]) => ({
            premise:
              premise === UNASSIGNED_KEY ? t("mobilePos.unassigned") : premise,
            online: c.online,
            offline: c.offline,
            total: c.online + c.offline,
          }))
          .sort((a, b) => b.total - a.total)
          .slice(0, 8)
      : [
          {
            premise: t("posDevices.noPremises"),
            online: 0,
            offline: 0,
            total: 0,
          },
        ];

  const onlinePercentage =
    totalUnits > 0 ? Math.round((onlineUnits / totalUnits) * 100) : 0;

  return (
    <div className="space-y-6">
      <FadeIn>
        <PageHeader
          eyebrow={t("posDevices.eyebrow")}
          title={t("posDevices.pageTitle")}
          description={t("posDevices.pageDesc")}
          actions={
            <Button
              variant="outline"
              size="sm"
              render={<Link href="/mobilepos" />}
            >
              <ArrowLeft className="size-4" />
              <span>{t("mobilePos.overviewTitle")}</span>
            </Button>
          }
        />
      </FadeIn>

      <Stagger className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StaggerItem>
          <KpiCard
            title={t("posDevices.kpiTotal")}
            value={totalUnits}
            description={t("posDevices.kpiTotalDesc")}
            icon={<Smartphone />}
            tone="brand"
          />
        </StaggerItem>
        <StaggerItem>
          <KpiCard
            title={t("posDevices.kpiWithIp")}
            value={onlineUnits}
            description={`${t("posDevices.kpiWithIpDesc")} (${onlinePercentage}%)`}
            icon={<CheckCircle2 />}
            tone="success"
          />
        </StaggerItem>
        <StaggerItem>
          <KpiCard
            title={t("mobilePos.withoutIp")}
            value={fiscalizationOffline}
            description={t("posDevices.noActiveIpTooltip")}
            icon={<AlertCircle />}
            tone={fiscalizationOffline > 0 ? "warning" : "default"}
          />
        </StaggerItem>
        <StaggerItem>
          <KpiCard
            title={t("posDevices.kpiPremises")}
            value={distinctPremises}
            description={t("posDevices.kpiPremisesDesc")}
            icon={<Building2 />}
            tone="default"
          />
        </StaggerItem>
      </Stagger>

      <FadeIn
        delay={0.08}
        className="grid grid-cols-1 gap-4 lg:grid-cols-2"
      >
        <ChartCard
          title={t("posDevices.chartConnectivityTitle")}
          description={t("posDevices.chartConnectivityDesc")}
        >
          <ChartDonut
            height={220}
            centerLabel={t("mobilePos.unitsCount")}
            data={[
              {
                label: t("posDevices.kpiWithIp"),
                value: onlineUnits,
                color: "var(--chart-2)",
              },
              {
                label: t("mobilePos.withoutIp"),
                value: fiscalizationOffline,
                color: "var(--chart-1)",
              },
            ]}
          />
        </ChartCard>

        <ChartCard
          title={t("posDevices.chartPremiseTitle")}
          description={t("posDevices.chartPremiseDesc")}
        >
          <ChartBar
            height={220}
            data={premiseChartData}
            categoryKey="premise"
            stacked
            series={[
              {
                key: "online",
                label: t("posDevices.kpiWithIp"),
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
      </FadeIn>

      <div className="space-y-4">
        <DeviceTable
          data={allDevices}
          canCreate={canCreate}
          canEdit={canEdit}
        />
      </div>
    </div>
  );
}

function DevicesDashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <KpiGrid>
        <Skeleton className="h-32 rounded-xl" />
        <Skeleton className="h-32 rounded-xl" />
        <Skeleton className="h-32 rounded-xl" />
        <Skeleton className="h-32 rounded-xl" />
      </KpiGrid>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
      <Skeleton className="h-96 rounded-xl" />
    </div>
  );
}

export default function Page() {
  return (
    <div className="flex-1 w-full space-y-6 p-4 md:p-6">
      <Suspense fallback={<DevicesDashboardSkeleton />}>
        <DevicesDashboard />
      </Suspense>
    </div>
  );
}

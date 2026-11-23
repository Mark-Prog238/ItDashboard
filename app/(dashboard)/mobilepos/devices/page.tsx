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

async function DevicesDashboard() {
  const session = await getCachedSession();
  const groups = session?.user?.id
    ? ((await getCachedUserGroups(session.user.id)) ?? [])
    : [];

  const canView = hasGroupsPermission("MOBILE_POS_DEVICES_VIEW", groups);
  if (!canView) {
    return (
      <UnauthorizedState
        title="Access Restricted — POS Units"
        description="Your Active Directory account does not have permission to view MobilePOS terminal inventory."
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
        : "Unassigned";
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

  const premiseChartData =
    premiseMap.size > 0
      ? Array.from(premiseMap.entries())
          .map(([premise, c]) => ({
            premise,
            online: c.online,
            offline: c.offline,
            total: c.online + c.offline,
          }))
          .sort((a, b) => b.total - a.total)
          .slice(0, 8)
      : [{ premise: "No premises", online: 0, offline: 0, total: 0 }];

  const onlinePercentage =
    totalUnits > 0 ? Math.round((onlineUnits / totalUnits) * 100) : 0;

  return (
    <div className="space-y-6">
      <FadeIn>
        <PageHeader
          eyebrow="Mobile POS"
          title="POS Units & Vehicle Terminals"
          description="Monitor live IPv4 heartbeats, VNC reachability (port 5900), and fiscalization premise assignments across Butan Plin fleet terminals."
          actions={
            <Button
              variant="outline"
              size="sm"
              render={<Link href="/mobilepos" />}
            >
              <ArrowLeft className="size-4" />
              <span>POS Overview</span>
            </Button>
          }
        />
      </FadeIn>

      <Stagger className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StaggerItem>
          <KpiCard
            title="Total Units"
            value={totalUnits}
            description="Configured MobilePOS terminals"
            icon={<Smartphone />}
            tone="brand"
          />
        </StaggerItem>
        <StaggerItem>
          <KpiCard
            title="Online Devices"
            value={onlineUnits}
            description={`Active IPv4 heartbeat (${onlinePercentage}%)`}
            icon={<CheckCircle2 />}
            tone="success"
          />
        </StaggerItem>
        <StaggerItem>
          <KpiCard
            title="Fiscalization Offline"
            value={fiscalizationOffline}
            description="Pending sync or unreachable"
            icon={<AlertCircle />}
            tone={fiscalizationOffline > 0 ? "warning" : "default"}
          />
        </StaggerItem>
        <StaggerItem>
          <KpiCard
            title="Business Premises"
            value={premiseMap.size}
            description="Active FiscBusinessPremiseID codes"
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
          title="Terminal Connectivity Breakdown"
          description="Online active IPv4 terminals vs offline fiscalization units"
        >
          <ChartDonut
            height={220}
            centerLabel="units"
            data={[
              {
                label: "Online Devices",
                value: onlineUnits,
                color: "var(--chart-2)",
              },
              {
                label: "Fiscalization Offline",
                value: fiscalizationOffline,
                color: "var(--chart-1)",
              },
            ]}
          />
        </ChartCard>

        <ChartCard
          title="Units by Business Premise"
          description="Distribution of online and offline POS terminals per FiscBusinessPremiseID"
        >
          <ChartBar
            height={220}
            data={premiseChartData}
            categoryKey="premise"
            stacked
            series={[
              {
                key: "online",
                label: "Online",
                color: "var(--chart-2)",
              },
              {
                key: "offline",
                label: "Offline",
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

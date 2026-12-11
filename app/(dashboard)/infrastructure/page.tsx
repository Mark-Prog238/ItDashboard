import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowRightIcon,
  CpuIcon,
  HardDriveIcon,
  MonitorIcon,
  ServerIcon,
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
import { requireAuthorized } from "@/features/auth/functions/auth-ldap-helper";
import { HypervCharts } from "@/features/hyperv/components/hyperv-charts";
import { getHypervInventory } from "@/features/hyperv/queries/hyperv-queries";
import { getServerT } from "@/lib/i18n/server";

function InfrastructureOverviewSkeleton() {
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

async function InfrastructureOverviewContent() {
  const [authResult, t] = await Promise.all([
    requireAuthorized(
      "HYPERV_VIEW",
      "infrastructure_overview_view",
      "hyperv_inventory"
    ),
    getServerT(),
  ]);

  if (!authResult.ok) {
    return (
      <UnauthorizedState
        title={t("common.accessRestricted")}
        description={t("common.accessRestrictedDescription")}
      />
    );
  }

  const data = await getHypervInventory();

  return (
    <MotionProvider>
      <div className="space-y-6">
        <PageHeader
          eyebrow={t("infrastructure.eyebrow")}
          title={t("infrastructure.overviewTitle")}
          description={t("infrastructure.overviewDesc")}
          actions={
            <Link
              href="/infrastructure/hyperv"
              className={buttonVariants({
                variant: "default",
                size: "default",
              })}
            >
              <ServerIcon className="size-4" />
              {t("infrastructure.openInventoryBtn")}
            </Link>
          }
        />

        <Stagger>
          <KpiGrid>
            <StaggerItem>
              <KpiCard
                title={t("infrastructure.kpiHosts")}
                value={data.summary.totalHosts}
                description={t("infrastructure.kpiHostsDesc", {
                  online: data.summary.onlineHosts,
                  total: data.summary.totalHosts,
                })}
                icon={<ServerIcon />}
                tone="brand"
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                title={t("infrastructure.kpiVms")}
                value={data.summary.totalVms}
                description={t("infrastructure.kpiVmsDesc", {
                  running: data.summary.runningVms,
                  stopped: data.summary.stoppedVms,
                })}
                icon={<MonitorIcon />}
                tone={data.summary.runningVms > 0 ? "success" : "default"}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                title={t("infrastructure.kpiCpu")}
                value={data.summary.allocatedVcpu}
                description={t("infrastructure.kpiCpuDesc", {
                  cores: data.summary.hostPhysicalCores,
                })}
                icon={<CpuIcon />}
                tone="default"
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                title={t("infrastructure.kpiRam")}
                value={`${data.summary.allocatedRamGb} GB`}
                description={t("infrastructure.kpiRamDesc", {
                  totalGb: data.summary.hostPhysicalRamGb,
                })}
                icon={<HardDriveIcon />}
                tone="default"
              />
            </StaggerItem>
          </KpiGrid>
        </Stagger>

        <FadeIn delay={0.05}>
          <HypervCharts
            hosts={data.hosts}
            vms={data.vms}
            summary={data.summary}
          />
        </FadeIn>

        <FadeIn delay={0.1}>
          <div className="flex flex-col justify-between gap-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold">
                {t("infrastructure.directoryBannerTitle")}
              </h2>
              <p className="text-xs text-muted-foreground">
                {t("infrastructure.directoryBannerDesc")}
              </p>
            </div>
            <Link
              href="/infrastructure/hyperv"
              className={buttonVariants({
                variant: "outline",
                size: "default",
              })}
            >
              {t("infrastructure.openInventoryBtn")}
              <ArrowRightIcon className="size-4" />
            </Link>
          </div>
        </FadeIn>
      </div>
    </MotionProvider>
  );
}

export default function InfrastructureOverviewPage() {
  return (
    <div className="flex-1 w-full space-y-6 p-4 md:p-6">
      <Suspense fallback={<InfrastructureOverviewSkeleton />}>
        <InfrastructureOverviewContent />
      </Suspense>
    </div>
  );
}

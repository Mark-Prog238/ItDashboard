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
  const authResult = await requireAuthorized(
    "HYPERV_VIEW",
    "infrastructure_overview_view",
    "hyperv_inventory"
  );

  if (!authResult.ok) {
    return (
      <UnauthorizedState
        title="Access Restricted"
        description="You do not have permission to view Infrastructure & Hyper-V dashboards."
      />
    );
  }

  const data = await getHypervInventory();

  return (
    <MotionProvider>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Infrastructure"
          title="Infrastructure & Virtualization Overview"
          description="Real-time capacity, virtual machine distribution, and compute allocation across Butan Plin Hyper-V clusters."
          actions={
            <Link
              href="/infrastructure/hyperv"
              className={buttonVariants({
                variant: "default",
                size: "default",
              })}
            >
              <ServerIcon className="size-4" />
              Manage Hyper-V Inventory
            </Link>
          }
        />

        <Stagger>
          <KpiGrid>
            <StaggerItem>
              <KpiCard
                title="Hyper-V Hosts"
                value={data.summary.totalHosts}
                description={`${data.summary.onlineHosts} online · ${data.summary.offlineHosts} offline`}
                icon={<ServerIcon />}
                tone="brand"
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                title="Virtual Machines"
                value={data.summary.totalVms}
                description={`${data.summary.runningVms} running · ${data.summary.stoppedVms} stopped`}
                icon={<MonitorIcon />}
                tone={data.summary.runningVms > 0 ? "success" : "default"}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                title="Allocated vCPUs"
                value={data.summary.allocatedVcpu}
                description={`${data.summary.hostPhysicalCores} physical host cores`}
                icon={<CpuIcon />}
                tone="default"
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                title="Allocated Memory"
                value={`${data.summary.allocatedRamGb} GB`}
                description={`${data.summary.hostPhysicalRamGb} GB physical host RAM`}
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
                Hyper-V Hosts & Virtual Machines Directory
              </h2>
              <p className="text-xs text-muted-foreground">
                Search across hostnames, VM names, IPv4/IPv6 addresses, guest
                operating systems, roles, and notes, or register new hosts and
                virtual machines.
              </p>
            </div>
            <Link
              href="/infrastructure/hyperv"
              className={buttonVariants({
                variant: "outline",
                size: "default",
              })}
            >
              Open Full Inventory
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

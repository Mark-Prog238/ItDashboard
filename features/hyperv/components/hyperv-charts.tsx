"use client";

import * as React from "react";
import { ChartCard } from "@/components/charts/chart-card";
import { ChartBar } from "@/components/charts/charts";
import { useTranslations } from "@/lib/i18n/client";
import type {
  HypervHost,
  HypervInventorySummary,
  HypervVm,
} from "../types";

export interface HypervChartsProps {
  hosts: HypervHost[];
  vms: HypervVm[];
  summary: HypervInventorySummary;
}

export function HypervCharts({ hosts, vms, summary }: HypervChartsProps) {
  const t = useTranslations();

  const vmStatusData = React.useMemo(
    () => [
      { status: t("hyperv.vmStatuses.running"), count: summary.runningVms },
      { status: t("hyperv.vmStatuses.stopped"), count: summary.stoppedVms },
      { status: t("hyperv.vmStatuses.paused"), count: summary.pausedVms },
      {
        status: t("hyperv.vmStatuses.maintenance"),
        count: summary.maintenanceVms,
      },
      {
        status: t("hyperv.vmStatuses.decommissioned"),
        count: summary.decommissionedVms,
      },
    ],
    [summary, t]
  );

  const hostAllocationData = React.useMemo(() => {
    if (hosts.length === 0) {
      return [
        {
          host: t("hyperv.noHostsYet"),
          vcpu: 0,
          ramGb: 0,
          vms: 0,
        },
      ];
    }

    return hosts.slice(0, 10).map((host) => {
      const hostVms = vms.filter((v) => v.host_id === host.id);
      const vcpu = hostVms.reduce((sum, v) => sum + (v.vcpu || 0), 0);
      const ramGb = Math.round(
        hostVms.reduce((sum, v) => sum + (v.ram_gb || 0), 0)
      );
      return {
        host: host.hostname,
        vcpu,
        ramGb,
        vms: hostVms.length,
      };
    });
  }, [hosts, vms, t]);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <ChartCard
        title={t("hyperv.chartVmStatusTitle")}
        description={t("hyperv.chartVmStatusDesc")}
      >
        <ChartBar
          data={vmStatusData}
          categoryKey="status"
          series={[
            {
              key: "count",
              label: t("hyperv.kpiVms"),
              color: "var(--chart-2)",
            },
          ]}
          height={230}
        />
      </ChartCard>

      <ChartCard
        title={t("hyperv.chartHostResourcesTitle")}
        description={t("hyperv.chartHostResourcesDesc")}
      >
        <ChartBar
          data={hostAllocationData}
          categoryKey="host"
          series={[
            {
              key: "vcpu",
              label: t("hyperv.kpiVcpu"),
              color: "var(--chart-1)",
            },
            {
              key: "ramGb",
              label: t("hyperv.kpiRam"),
              color: "var(--chart-2)",
            },
          ]}
          height={230}
        />
      </ChartCard>
    </div>
  );
}

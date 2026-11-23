"use client";

import * as React from "react";
import { ChartCard } from "@/components/charts/chart-card";
import { ChartBar } from "@/components/charts/charts";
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
  const vmStatusData = React.useMemo(
    () => [
      { status: "Running", count: summary.runningVms },
      { status: "Stopped", count: summary.stoppedVms },
      { status: "Paused", count: summary.pausedVms },
      { status: "Maintenance", count: summary.maintenanceVms },
    ],
    [summary]
  );

  const hostAllocationData = React.useMemo(() => {
    if (hosts.length === 0) {
      return [
        {
          host: "No hosts yet",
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
  }, [hosts, vms]);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <ChartCard
        title="Virtual Machines by Status"
        description="Distribution across Running, Stopped, Paused, and Maintenance states"
      >
        <ChartBar
          data={vmStatusData}
          categoryKey="status"
          series={[
            {
              key: "count",
              label: "Virtual Machines",
              color: "var(--chart-2)",
            },
          ]}
          height={230}
        />
      </ChartCard>

      <ChartCard
        title="Resource Allocation per Hyper-V Host"
        description="Allocated vCPUs and RAM (GB) across virtual machines on each host"
      >
        <ChartBar
          data={hostAllocationData}
          categoryKey="host"
          series={[
            {
              key: "vcpu",
              label: "Allocated vCPU",
              color: "var(--chart-1)",
            },
            {
              key: "ramGb",
              label: "Allocated RAM (GB)",
              color: "var(--chart-2)",
            },
          ]}
          height={230}
        />
      </ChartCard>
    </div>
  );
}

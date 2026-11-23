"use client";

import * as React from "react";
import { ChartCard } from "@/components/charts/chart-card";
import { ChartBar } from "@/components/charts/charts";
import type { ServicesStatusResult, ServiceStatusItem } from "../types";

export interface ServiceStatusChartsProps {
  services: ServiceStatusItem[];
  summary: ServicesStatusResult["summary"];
}

export function ServiceStatusCharts({
  services,
  summary,
}: ServiceStatusChartsProps) {
  const healthDistributionData = React.useMemo(
    () => [
      { status: "Operational", count: summary.operational },
      { status: "Degraded", count: summary.degraded },
      { status: "Outage", count: summary.outage },
      { status: "Maintenance", count: summary.maintenance },
      { status: "Unreachable", count: summary.unknown },
    ],
    [summary]
  );

  const providerData = React.useMemo(() => {
    const categories = [
      "Microsoft Cloud & M365",
      "Network & Edge",
      "Developer & DevOps",
      "Cloud Infrastructure",
    ] as const;

    return categories.map((cat) => {
      const inCat = services.filter((s) => s.category === cat);
      return {
        category:
          cat === "Microsoft Cloud & M365"
            ? "Microsoft & M365"
            : cat === "Developer & DevOps"
            ? "Dev & DevOps"
            : cat === "Cloud Infrastructure"
            ? "Cloud Infra"
            : "Network & Edge",
        healthy: inCat.filter((s) => s.health === "operational").length,
        issues: inCat.filter((s) => s.health !== "operational").length,
      };
    });
  }, [services]);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <ChartCard
        title="Service Health Breakdown"
        description="Current operational vs. degraded, outage, and unreachable services"
      >
        <ChartBar
          data={healthDistributionData}
          categoryKey="status"
          series={[
            {
              key: "count",
              label: "Services",
              color: "var(--chart-2)",
            },
          ]}
          height={230}
        />
      </ChartCard>

      <ChartCard
        title="Health by Service Category"
        description="Operational vs. impacted services across Microsoft 365, Network, DevOps, and Cloud"
      >
        <ChartBar
          data={providerData}
          categoryKey="category"
          series={[
            {
              key: "healthy",
              label: "Operational",
              color: "var(--chart-2)",
            },
            {
              key: "issues",
              label: "Degraded / Unreachable",
              color: "var(--chart-1)",
            },
          ]}
          height={230}
        />
      </ChartCard>
    </div>
  );
}

"use client";

import * as React from "react";
import { ChartCard } from "@/components/charts/chart-card";
import { ChartBar } from "@/components/charts/charts";
import type {
  SecurityAdvisoriesResult,
  SecurityAdvisory,
} from "../types";

export interface AdvisoriesChartsProps {
  advisories: SecurityAdvisory[];
  summary: SecurityAdvisoriesResult["summary"];
}

export function AdvisoriesCharts({
  advisories,
  summary,
}: AdvisoriesChartsProps) {
  const severityData = React.useMemo(
    () => [
      { severity: "Critical", count: summary.critical },
      { severity: "High", count: summary.high },
      { severity: "Medium", count: summary.medium },
      { severity: "Low", count: summary.low },
      { severity: "Unknown", count: summary.unknown },
    ],
    [summary]
  );

  const sourceData = React.useMemo(() => {
    const ubuntu = advisories.filter((a) => a.source === "ubuntu-usn").length;
    const cisa = advisories.filter((a) => a.source === "cisa-kev").length;
    const nvd = advisories.filter((a) => a.source === "nvd-cve").length;
    return [
      {
        source: "Ubuntu USN",
        advisories: ubuntu,
        exploited: advisories.filter(
          (a) => a.source === "ubuntu-usn" && a.isActivelyExploited
        ).length,
      },
      {
        source: "CISA KEV",
        advisories: cisa,
        exploited: advisories.filter(
          (a) => a.source === "cisa-kev" && a.isActivelyExploited
        ).length,
      },
      {
        source: "NVD CVE",
        advisories: nvd,
        exploited: advisories.filter(
          (a) => a.source === "nvd-cve" && a.isActivelyExploited
        ).length,
      },
    ];
  }, [advisories]);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <ChartCard
        title="Advisories by Severity"
        description="Distribution across Critical, High, Medium, Low, and Unknown classifications"
      >
        <ChartBar
          data={severityData}
          categoryKey="severity"
          series={[
            {
              key: "count",
              label: "Advisories",
              color: "var(--chart-1)",
            },
          ]}
          height={230}
        />
      </ChartCard>

      <ChartCard
        title="Threat Intelligence by Feed Source"
        description="Total advisories vs. actively exploited vulnerabilities per upstream source"
      >
        <ChartBar
          data={sourceData}
          categoryKey="source"
          series={[
            {
              key: "advisories",
              label: "Total Advisories",
              color: "var(--chart-2)",
            },
            {
              key: "exploited",
              label: "Actively Exploited (KEV)",
              color: "var(--chart-1)",
            },
          ]}
          height={230}
        />
      </ChartCard>
    </div>
  );
}

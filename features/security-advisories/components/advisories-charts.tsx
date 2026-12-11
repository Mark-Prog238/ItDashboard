"use client";

import * as React from "react";
import { ChartCard } from "@/components/charts/chart-card";
import { ChartBar } from "@/components/charts/charts";
import { useTranslations } from "@/lib/i18n/client";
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
  const t = useTranslations();

  const severityData = React.useMemo(
    () => [
      { severity: t("advisories.severities.Critical"), count: summary.critical },
      { severity: t("advisories.severities.High"), count: summary.high },
      { severity: t("advisories.severities.Medium"), count: summary.medium },
      { severity: t("advisories.severities.Low"), count: summary.low },
      { severity: t("advisories.severities.Unknown"), count: summary.unknown },
    ],
    [summary, t]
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
        title={t("advisories.chartSeverityTitle")}
        description={t("advisories.chartSeverityDesc")}
      >
        <ChartBar
          data={severityData}
          categoryKey="severity"
          series={[
            {
              key: "count",
              label: t("dashboard.domains.advisories"),
              color: "var(--chart-1)",
            },
          ]}
          height={230}
        />
      </ChartCard>

      <ChartCard
        title={t("advisories.chartSourceTitle")}
        description={t("advisories.chartSourceDesc")}
      >
        <ChartBar
          data={sourceData}
          categoryKey="source"
          series={[
            {
              key: "advisories",
              label: t("advisories.kpiTotal"),
              color: "var(--chart-2)",
            },
            {
              key: "exploited",
              label: t("advisories.kpiKev"),
              color: "var(--chart-1)",
            },
          ]}
          height={230}
        />
      </ChartCard>
    </div>
  );
}

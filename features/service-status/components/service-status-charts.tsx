"use client";

import * as React from "react";
import { ChartCard } from "@/components/charts/chart-card";
import { ChartBar } from "@/components/charts/charts";
import { useTranslations } from "@/lib/i18n/client";
import type { ServicesStatusResult, ServiceStatusItem } from "../types";

export interface ServiceStatusChartsProps {
  services: ServiceStatusItem[];
  summary: ServicesStatusResult["summary"];
}

export function ServiceStatusCharts({
  services,
  summary,
}: ServiceStatusChartsProps) {
  const t = useTranslations();

  const healthDistributionData = React.useMemo(
    () => [
      { status: t("status.healthLabels.operational"), count: summary.operational },
      { status: t("status.healthLabels.degraded"), count: summary.degraded },
      { status: t("status.healthLabels.outage"), count: summary.outage },
      { status: t("status.healthLabels.maintenance"), count: summary.maintenance },
      { status: t("status.healthLabels.unknown"), count: summary.unknown },
    ],
    [summary, t]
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
        category: t(`status.categories.${cat}`),
        healthy: inCat.filter((s) => s.health === "operational").length,
        issues: inCat.filter((s) => s.health !== "operational").length,
      };
    });
  }, [services, t]);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <ChartCard
        title={t("status.chartHealthTitle")}
        description={t("status.chartHealthDesc")}
      >
        <ChartBar
          data={healthDistributionData}
          categoryKey="status"
          series={[
            {
              key: "count",
              label: t("dashboard.domains.services"),
              color: "var(--chart-2)",
            },
          ]}
          height={230}
        />
      </ChartCard>

      <ChartCard
        title={t("status.chartCategoryTitle")}
        description={t("status.chartCategoryDesc")}
      >
        <ChartBar
          data={providerData}
          categoryKey="category"
          series={[
            {
              key: "healthy",
              label: t("status.healthLabels.operational"),
              color: "var(--chart-2)",
            },
            {
              key: "issues",
              label: t("status.tabImpacted"),
              color: "var(--chart-1)",
            },
          ]}
          height={230}
        />
      </ChartCard>
    </div>
  );
}

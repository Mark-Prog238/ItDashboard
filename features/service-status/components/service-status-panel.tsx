"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ActivityIcon,
  AlertCircleIcon,
  AlertTriangleIcon,
  CheckCircle2Icon,
  ClockIcon,
  ExternalLinkIcon,
  SearchIcon,
  ServerCrashIcon,
  WrenchIcon,
} from "lucide-react";
import { cn } from "cn";
import { KpiCard, KpiGrid } from "@/components/dashboard/kpi-card";
import {
  EASE_OUT,
  FadeIn,
  MotionProvider,
  Stagger,
  StaggerItem,
} from "@/components/motion/motion-primitives";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTranslations } from "@/lib/i18n/client";
import type {
  ServiceHealthLevel,
  ServicesStatusResult,
} from "../types";
import { ServiceStatusCharts } from "./service-status-charts";

const HEALTH_BADGE_CLASSES: Record<ServiceHealthLevel, string> = {
  operational:
    "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/30",
  degraded:
    "bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/30",
  outage: "bg-destructive/15 text-destructive ring-1 ring-destructive/30",
  maintenance:
    "bg-sky-500/15 text-sky-700 dark:text-sky-300 ring-1 ring-sky-500/30",
  unknown: "bg-muted text-muted-foreground ring-1 ring-foreground/15",
};

function HealthStatusIcon({ health }: { health: ServiceHealthLevel }) {
  switch (health) {
    case "operational":
      return (
        <CheckCircle2Icon className="size-4 text-emerald-600 dark:text-emerald-400" />
      );
    case "degraded":
      return (
        <AlertTriangleIcon className="size-4 text-amber-600 dark:text-amber-400" />
      );
    case "outage":
      return <ServerCrashIcon className="size-4 text-destructive" />;
    case "maintenance":
      return <WrenchIcon className="size-4 text-sky-600 dark:text-sky-400" />;
    case "unknown":
      return <AlertCircleIcon className="size-4 text-muted-foreground" />;
  }
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 16)} UTC`;
  } catch {
    return iso;
  }
}

export interface ServiceStatusPanelProps {
  data: ServicesStatusResult;
}

export function ServiceStatusPanel({ data }: ServiceStatusPanelProps) {
  const t = useTranslations();
  const [searchQuery, setSearchQuery] = React.useState("");
  const [healthFilter, setHealthFilter] = React.useState<string>("all");

  const unreachableServices = data.services.filter(
    (s) => s.health === "unknown" || Boolean(s.error)
  );
  const impactedCount =
    data.summary.degraded +
    data.summary.outage +
    data.summary.maintenance +
    data.summary.unknown;

  const filteredServices = React.useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return data.services.filter((svc) => {
      if (healthFilter === "issues" && svc.health === "operational") {
        return false;
      }
      if (
        healthFilter !== "all" &&
        healthFilter !== "issues" &&
        svc.health !== healthFilter
      ) {
        return false;
      }
      if (!needle) return true;
      return (
        svc.name.toLowerCase().includes(needle) ||
        svc.provider.toLowerCase().includes(needle) ||
        svc.category.toLowerCase().includes(needle) ||
        svc.statusLabel.toLowerCase().includes(needle) ||
        svc.incidents.some(
          (inc) =>
            inc.title.toLowerCase().includes(needle) ||
            inc.summary.toLowerCase().includes(needle)
        )
      );
    });
  }, [data.services, searchQuery, healthFilter]);

  return (
    <MotionProvider>
      <div className="space-y-6">
        <Stagger>
          <KpiGrid>
            <StaggerItem>
              <KpiCard
                title={t("status.kpiTotal")}
                value={data.summary.total}
                description={`${t("status.checkedPrefix")} ${formatTimestamp(data.fetchedAt)}`}
                icon={<ActivityIcon />}
                tone="default"
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                title={t("status.kpiOperational")}
                value={data.summary.operational}
                description={t("status.kpiOperationalDesc")}
                icon={<CheckCircle2Icon />}
                tone={
                  data.summary.operational === data.summary.total
                    ? "success"
                    : "default"
                }
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                title={t("status.kpiDegraded")}
                value={impactedCount}
                description={t("status.kpiDegradedDesc", {
                  outage: data.summary.outage,
                  degraded: data.summary.degraded + data.summary.unknown,
                  maintenance: data.summary.maintenance,
                })}
                icon={<AlertTriangleIcon />}
                tone={
                  data.summary.outage > 0
                    ? "danger"
                    : impactedCount > 0
                      ? "warning"
                      : "success"
                }
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                title={t("status.kpiIncidents")}
                value={data.summary.activeIncidents}
                description={t("status.kpiIncidentsDesc")}
                icon={<ServerCrashIcon />}
                tone={data.summary.activeIncidents > 0 ? "danger" : "success"}
              />
            </StaggerItem>
          </KpiGrid>
        </Stagger>

        {unreachableServices.length > 0 ? (
          <Alert variant="destructive">
            <AlertTriangleIcon />
            <AlertTitle>
              {t("status.degradedAlertTitle")} ({unreachableServices.length} /{" "}
              {data.services.length})
            </AlertTitle>
            <AlertDescription>
              {unreachableServices
                .map((s) => `${s.name}: ${s.error ?? t(`status.statusText.${s.health}`)}`)
                .join(" | ")}
            </AlertDescription>
          </Alert>
        ) : null}

        <FadeIn delay={0.05}>
          <ServiceStatusCharts
            services={data.services}
            summary={data.summary}
          />
        </FadeIn>

        <FadeIn delay={0.1}>
          <div className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t("status.searchPlaceholder")}
                  aria-label={t("status.searchAria")}
                  className="pl-8"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "all", label: t("status.tabAll") },
                  { id: "operational", label: t("status.tabOperational") },
                  { id: "issues", label: t("status.tabImpacted") },
                ].map((tab) => (
                  <Button
                    key={tab.id}
                    type="button"
                    size="sm"
                    variant={healthFilter === tab.id ? "default" : "outline"}
                    onClick={() => setHealthFilter(tab.id)}
                  >
                    {tab.label}
                  </Button>
                ))}
              </div>
            </div>

            {filteredServices.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed py-12 text-center">
                <p className="text-sm font-medium">{t("status.emptyTitle")}</p>
                <p className="text-xs text-muted-foreground">
                  {t("status.emptyDesc")}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <AnimatePresence initial={false}>
                  {filteredServices.map((svc) => {
                    const badgeClass = HEALTH_BADGE_CLASSES[svc.health];
                    const badgeLabel = t(`status.healthLabels.${svc.health}`);
                    const categoryLabel =
                      svc.category === "Microsoft Cloud & M365" ||
                      svc.category === "Cloud Infrastructure" ||
                      svc.category === "Developer & DevOps" ||
                      svc.category === "Network & Edge"
                        ? t(`status.categories.${svc.category}`)
                        : svc.category;
                    return (
                      <motion.div
                        key={svc.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.22, ease: EASE_OUT }}
                        className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-2">
                                <HealthStatusIcon health={svc.health} />
                                <h3 className="truncate text-sm font-semibold text-foreground">
                                  {svc.name}
                                </h3>
                              </div>
                              <p className="text-xs text-muted-foreground">
                                {categoryLabel} · {svc.provider}
                              </p>
                            </div>

                            <span
                              className={cn(
                                "inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-xs font-medium",
                                badgeClass
                              )}
                            >
                              {badgeLabel}
                            </span>
                          </div>

                          <p className="text-xs font-medium text-foreground">
                            {svc.health === "operational"
                              ? t("status.statusText.operational")
                              : svc.health === "unknown"
                                ? t("status.statusText.unknown")
                                : svc.statusLabel}
                          </p>

                          {svc.error ? (
                            <p className="rounded-md bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-700 dark:text-amber-300">
                              {svc.error}
                            </p>
                          ) : null}

                          {svc.incidents.length > 0 ? (
                            <div className="space-y-2 border-t pt-2">
                              <p className="text-xs font-semibold text-destructive tabular-nums">
                                {t("status.activeIncidentsLabel", {
                                  count: svc.incidents.length,
                                })}
                              </p>
                              {svc.incidents.slice(0, 3).map((inc) => (
                                <div
                                  key={inc.id}
                                  className="space-y-1 rounded-lg bg-muted/60 p-2.5 text-xs"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold text-foreground">
                                      {inc.title}
                                    </span>
                                    <span className="shrink-0 rounded bg-background px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                                      {inc.status}
                                    </span>
                                  </div>
                                  <p className="text-muted-foreground">
                                    {inc.summary}
                                  </p>
                                  <div className="flex items-center justify-between pt-1 text-[11px] text-muted-foreground tabular-nums">
                                    <span>
                                      {t("status.updatedPrefix")}{" "}
                                      {formatTimestamp(inc.updatedAt)}
                                    </span>
                                    {inc.url &&
                                    inc.url.startsWith("https://") ? (
                                      <a
                                        href={inc.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                                      >
                                        {t("status.detailsLink")}
                                        <ExternalLinkIcon className="size-3" />
                                      </a>
                                    ) : null}
                                  </div>
                                </div>
                              ))}
                              {svc.incidents.length > 3 ? (
                                <p className="text-xs text-muted-foreground tabular-nums">
                                  {t("status.moreIncidents", {
                                    count: svc.incidents.length - 3,
                                  })}
                                </p>
                              ) : null}
                            </div>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <ClockIcon className="size-3.5" />
                            {t("status.checkedPrefix")}{" "}
                            {formatTimestamp(svc.lastCheckedAt)}
                          </span>

                          {svc.sourceUrl.startsWith("https://") ? (
                            <a
                              href={svc.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={cn(
                                buttonVariants({
                                  variant: "ghost",
                                  size: "xs",
                                }),
                                "gap-1"
                              )}
                            >
                              {t("status.statusPageBtn")}
                              <ExternalLinkIcon className="size-3" />
                            </a>
                          ) : null}
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </div>
        </FadeIn>
      </div>
    </MotionProvider>
  );
}

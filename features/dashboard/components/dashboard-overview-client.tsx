"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  FileText,
  Layers,
  Server,
  Settings,
  Shield,
  ShieldAlert,
  Smartphone,
  Terminal,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { KpiCard, KpiGrid } from "@/components/dashboard/kpi-card";
import { ChartCard } from "@/components/charts/chart-card";
import { ChartBar, ChartDonut } from "@/components/charts/charts";
import {
  EASE_OUT,
  FadeIn,
  Stagger,
  StaggerItem,
} from "@/components/motion/motion-primitives";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "cn";
import { useLocale, useTranslations } from "@/lib/i18n/client";
import type { DashboardOverviewData } from "../types";

export function DashboardOverviewClient({
  data,
}: {
  data: DashboardOverviewData;
}) {
  const { intlLocale } = useLocale();
  const t = useTranslations();
  const {
    userName,
    userEmail,
    userGroupsCount,
    permissions,
    posDevices,
    posUsers,
    advisories,
    serviceStatus,
    hyperv,
    audit,
  } = data;

  const [activeTab, setActiveTab] = React.useState<"all" | "operations" | "security">("all");

  // Build authorized quick-access domain cards
  const authorizedModules = React.useMemo(() => {
    const items: {
      id: string;
      title: string;
      category: string;
      description: string;
      href: string;
      metricLabel: string;
      metricValue: string;
      icon: React.ReactNode;
    }[] = [];

    if (permissions.canViewPosDevices && posDevices) {
      items.push({
        id: "pos-devices",
        title: t("dashboard.modules.posDevicesTitle"),
        category: t("nav.categories.mobile-pos"),
        description: t("dashboard.modules.posDevicesDesc"),
        href: "/mobilepos/devices",
        metricLabel: t("dashboard.domains.posUnits"),
        metricValue: `${posDevices.online} / ${posDevices.total}`,
        icon: <Terminal className="size-4" />,
      });
    }
    if (permissions.canViewPosUsers && posUsers) {
      items.push({
        id: "pos-users",
        title: t("dashboard.modules.posUsersTitle"),
        category: t("nav.categories.mobile-pos"),
        description: t("dashboard.modules.posUsersDesc"),
        href: "/mobilepos/users",
        metricLabel: t("dashboard.domains.operators"),
        metricValue: String(posUsers.total),
        icon: <Users className="size-4" />,
      });
    }
    if (permissions.canViewHyperv && hyperv) {
      items.push({
        id: "hyperv",
        title: t("dashboard.modules.hypervTitle"),
        category: t("nav.categories.infrastructure"),
        description: t("dashboard.modules.hypervDesc"),
        href: "/infrastructure/hyperv",
        metricLabel: `${t("hyperv.kpiHosts")} / ${t("hyperv.kpiVms")}`,
        metricValue: `${hyperv.totalHosts} / ${hyperv.totalVms}`,
        icon: <Server className="size-4" />,
      });
    }
    if (permissions.canViewPrimopredaja) {
      items.push({
        id: "primopredaja",
        title: t("dashboard.modules.primopredajaTitle"),
        category: t("nav.categories.operations"),
        description: t("dashboard.modules.primopredajaDesc"),
        href: "/primopredaja",
        metricLabel: t("common.actions"),
        metricValue: "DOCX & PDF",
        icon: <FileText className="size-4" />,
      });
    }
    if (permissions.canViewAdvisories && advisories) {
      items.push({
        id: "advisories",
        title: t("dashboard.modules.advisoriesTitle"),
        category: t("nav.categories.security-status"),
        description: t("dashboard.modules.advisoriesDesc"),
        href: "/security/advisories",
        metricLabel: `${t("advisories.severities.Critical")} / KEV`,
        metricValue: `${advisories.critical} / ${advisories.kevCount}`,
        icon: <ShieldAlert className="size-4" />,
      });
    }
    if (permissions.canViewServiceStatus && serviceStatus) {
      items.push({
        id: "status",
        title: t("dashboard.modules.statusTitle"),
        category: t("nav.categories.security-status"),
        description: t("dashboard.modules.statusDesc"),
        href: "/status",
        metricLabel: t("status.healthLabels.operational"),
        metricValue: `${serviceStatus.operational} / ${serviceStatus.total}`,
        icon: <Activity className="size-4" />,
      });
    }
    if (permissions.canViewAdminLogs && audit) {
      items.push({
        id: "admin-logs",
        title: t("dashboard.modules.adminLogsTitle"),
        category: t("nav.categories.administration"),
        description: t("dashboard.modules.adminLogsDesc"),
        href: "/admin/logs",
        metricLabel: t("admin.kpiAuditTotal"),
        metricValue: String(audit.total),
        icon: <ClipboardList className="size-4" />,
      });
    }

    return items;
  }, [
    t,
    permissions,
    posDevices,
    posUsers,
    hyperv,
    advisories,
    serviceStatus,
    audit,
  ]);

  // Aggregate authorized domain bar chart data (always non-empty so Recharts SVG renders cleanly)
  const crossDomainChartData = React.useMemo(() => {
    const rows: { domain: string; active: number; attention: number }[] = [];
    if (permissions.canViewPosDevices && posDevices) {
      rows.push({
        domain: t("dashboard.domains.posUnits"),
        active: posDevices.online,
        attention: posDevices.offline,
      });
    }
    if (permissions.canViewPosUsers && posUsers) {
      rows.push({
        domain: t("dashboard.domains.operators"),
        active: posUsers.withVat,
        attention: posUsers.withoutVat,
      });
    }
    if (permissions.canViewHyperv && hyperv) {
      rows.push({
        domain: t("dashboard.domains.hypervVms"),
        active: hyperv.runningVms,
        attention: hyperv.stoppedVms,
      });
    }
    if (permissions.canViewServiceStatus && serviceStatus) {
      rows.push({
        domain: t("dashboard.domains.services"),
        active: serviceStatus.operational,
        attention:
          serviceStatus.degraded +
          serviceStatus.outage +
          serviceStatus.unknown +
          serviceStatus.maintenance,
      });
    }
    if (permissions.canViewAdvisories && advisories) {
      rows.push({
        domain: t("dashboard.domains.advisories"),
        active: advisories.low + advisories.medium,
        attention: advisories.critical + advisories.high,
      });
    }
    if (rows.length === 0) {
      rows.push({
        domain: t("dashboard.domains.account"),
        active: 1,
        attention: 0,
      });
    }
    return rows;
  }, [
    t,
    permissions,
    posDevices,
    posUsers,
    hyperv,
    serviceStatus,
    advisories,
  ]);

  const sortedServices = React.useMemo(() => {
    if (!serviceStatus) return [];
    const rank: Record<string, number> = {
      outage: 0,
      degraded: 1,
      unknown: 2,
      maintenance: 3,
      operational: 4,
    };
    return [...serviceStatus.services].sort(
      (a, b) => (rank[a.health] ?? 9) - (rank[b.health] ?? 9)
    );
  }, [serviceStatus]);

  const localizedHypervByStatus = React.useMemo(() => {
    if (!hyperv) return [];
    const labelMap: Record<string, string> = {
      running: t("hyperv.vmStatuses.running"),
      stopped: t("hyperv.vmStatuses.stopped"),
      paused: t("hyperv.vmStatuses.paused"),
      maintenance: t("hyperv.vmStatuses.maintenance"),
      decommissioned: t("hyperv.vmStatuses.decommissioned"),
    };
    return hyperv.byStatus.map((row) => ({
      status: labelMap[row.status] ?? row.status,
      count: row.count,
    }));
  }, [hyperv, t]);

  const localizedAuditByStatus = React.useMemo(() => {
    if (!audit) return [];
    const labelMap: Record<string, string> = {
      success: t("auditLogs.statuses.success"),
      denied: t("auditLogs.statuses.denied"),
      failure: t("auditLogs.statuses.failure"),
      error: t("auditLogs.statuses.error"),
    };
    return audit.byStatus.map((row) => ({
      status: labelMap[row.status] ?? row.status,
      count: row.count,
    }));
  }, [audit, t]);

  const authDescription =
    authorizedModules.length > 0
      ? t("dashboard.authSubtitle", {
          email: userEmail || "—",
          modules: authorizedModules.length,
          groups: userGroupsCount,
        })
      : t("dashboard.noGroupsDesc");

  const serviceAttentionCount = serviceStatus
    ? serviceStatus.degraded + serviceStatus.outage + serviceStatus.unknown
    : 0;

  return (
    <div className="flex-1 w-full space-y-6 p-4 md:p-6">
      <FadeIn>
        <PageHeader
          eyebrow={t("dashboard.eyebrow")}
          title={t("dashboard.title", { name: userName })}
          description={authDescription}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label={t("dashboard.eyebrow")}
                className="inline-flex items-center rounded-lg border bg-muted/50 p-0.5 text-xs"
              >
                {(
                  [
                    { id: "all", label: t("dashboard.tabAll") },
                    { id: "operations", label: t("dashboard.tabOps") },
                    { id: "security", label: t("dashboard.tabSecurity") },
                  ] as const
                ).map((tab) => {
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveTab(tab.id)}
                      className={cn(
                        "relative rounded-md px-2.5 py-1 font-medium transition-colors",
                        isActive
                          ? "text-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {isActive ? (
                        <motion.span
                          layoutId="dashboard-tab-pill"
                          transition={{ duration: 0.22, ease: EASE_OUT }}
                          className="absolute inset-0 rounded-md bg-background shadow-xs ring-1 ring-foreground/10"
                        />
                      ) : null}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
              <Link
                href="/settings"
                className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
              >
                <Settings className="size-3.5" />
                {t("dashboard.customizeNavbar")}
              </Link>
            </div>
          }
        />
      </FadeIn>

      {/* Top Brand Accent Status Strip */}
      <FadeIn delay={0.04}>
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-sm ring-1 ring-foreground/5"
          style={{ borderLeftWidth: 4, borderLeftColor: "#df2b2a" }}
        >
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-flex size-2.5 rounded-full"
              style={{ backgroundColor: "#df2b2a" }}
            />
            <span className="font-medium">
              {t("dashboard.roleScopedTitle")}
            </span>
            <span className="hidden text-xs text-muted-foreground sm:inline">
              {t("dashboard.roleScopedDesc")}
            </span>
          </div>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {t("dashboard.syncedAt", {
              time: new Date(data.generatedAt).toLocaleTimeString(intlLocale, {
                timeZone: "Europe/Ljubljana",
                hour: "2-digit",
                minute: "2-digit",
              }),
            })}
          </span>
        </div>
      </FadeIn>

      {/* KPI Strip — strictly scoped to authorized domains */}
      <Stagger className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {permissions.canViewPosDevices && posDevices ? (
          <StaggerItem>
            <KpiCard
              title={t("dashboard.kpiPosTitle")}
              value={`${posDevices.online} / ${posDevices.total}`}
              description={t("dashboard.kpiPosDesc", {
                active: posDevices.online,
                premises: posDevices.distinctPremises,
              })}
              icon={<Smartphone />}
              tone={posDevices.offline > 0 ? "warning" : "success"}
            />
          </StaggerItem>
        ) : null}

        {permissions.canViewPosUsers && posUsers ? (
          <StaggerItem>
            <KpiCard
              title={t("dashboard.kpiOperatorsTitle")}
              value={posUsers.total}
              description={t("dashboard.kpiOperatorsDesc", {
                withVat: posUsers.withVat,
                withEmail: posUsers.withEmail,
              })}
              icon={<Users />}
              tone="brand"
            />
          </StaggerItem>
        ) : null}

        {permissions.canViewHyperv && hyperv ? (
          <StaggerItem>
            <KpiCard
              title={t("dashboard.kpiHypervTitle")}
              value={`${hyperv.runningVms} / ${hyperv.totalVms}`}
              description={t("dashboard.kpiHypervDesc", {
                hosts: hyperv.totalHosts,
                vcpu: hyperv.allocatedVcpu,
                ram: hyperv.allocatedRamGb,
              })}
              icon={<Server />}
              tone="default"
            />
          </StaggerItem>
        ) : null}

        {permissions.canViewAdvisories && advisories ? (
          <StaggerItem>
            <KpiCard
              title={t("dashboard.kpiAdvisoriesTitle")}
              value={advisories.critical + advisories.high}
              description={t("dashboard.kpiAdvisoriesDesc", {
                critical: advisories.critical,
                kev: advisories.kevCount,
              })}
              icon={<AlertTriangle />}
              tone={advisories.critical > 0 ? "danger" : "warning"}
            />
          </StaggerItem>
        ) : null}

        {permissions.canViewServiceStatus && serviceStatus ? (
          <StaggerItem>
            <KpiCard
              title={t("dashboard.kpiServicesTitle")}
              value={`${serviceStatus.operational} / ${serviceStatus.total}`}
              description={
                serviceAttentionCount > 0 || serviceStatus.activeIncidents > 0
                  ? t("dashboard.kpiServicesAttention", {
                      count: serviceAttentionCount,
                      incidents: serviceStatus.activeIncidents,
                    })
                  : t("dashboard.kpiServicesOk")
              }
              icon={<CheckCircle2 />}
              tone={
                serviceStatus.outage > 0
                  ? "danger"
                  : serviceAttentionCount > 0 || serviceStatus.activeIncidents > 0
                    ? "warning"
                    : "success"
              }
            />
          </StaggerItem>
        ) : null}

        {permissions.canViewAdminLogs && audit ? (
          <StaggerItem>
            <KpiCard
              title={t("dashboard.kpiAuditTitle")}
              value={audit.total}
              description={t("dashboard.kpiAuditDesc", {
                success: audit.recentSuccess,
                denied: audit.recentDenied,
                failure: audit.recentFailureOrError,
              })}
              icon={<Shield />}
              tone={audit.recentDenied > 0 ? "warning" : "default"}
            />
          </StaggerItem>
        ) : null}

        {authorizedModules.length === 0 ? (
          <StaggerItem className="sm:col-span-2 xl:col-span-4">
            <KpiCard
              title={t("dashboard.kpiSessionTitle")}
              value={userName}
              description={t("dashboard.noGroupsDesc")}
              icon={<Layers />}
              tone="brand"
            />
          </StaggerItem>
        ) : null}
      </Stagger>

      {/* Interactive Recharts Section — strictly scoped to authorized permissions */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.22, ease: EASE_OUT }}
          className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3"
        >
          {/* Chart 1: Cross-Domain Health Bar Chart (Always present so svg.recharts-surface is guaranteed) */}
          <ChartCard
            title={t("dashboard.chartCrossDomainTitle")}
            description={t("dashboard.chartCrossDomainDesc")}
          >
            <ChartBar
              data={crossDomainChartData}
              categoryKey="domain"
              series={[
                {
                  key: "active",
                  label: t("dashboard.chartHealthySeries"),
                  color: "var(--chart-2)",
                },
                {
                  key: "attention",
                  label: t("dashboard.chartAttentionSeries"),
                  color: "var(--chart-1)",
                },
              ]}
              height={240}
            />
          </ChartCard>

          {/* Chart 2: Mobile POS Units by Premise + Online Donut */}
          {permissions.canViewPosDevices && posDevices && activeTab !== "security" ? (
            <ChartCard
              title={t("dashboard.chartPosByPremiseTitle")}
              description={t("dashboard.chartPosByPremiseDesc")}
              action={
                <Link
                  href="/mobilepos"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  {t("dashboard.viewDetails")} <ArrowUpRight className="size-3.5" />
                </Link>
              }
            >
              <ChartBar
                data={
                  posDevices.byPremise.length > 0
                    ? posDevices.byPremise
                    : [
                        {
                          premise: t("common.all"),
                          online: posDevices.online,
                          offline: posDevices.offline,
                        },
                      ]
                }
                categoryKey="premise"
                series={[
                  { key: "online", label: t("mobilePos.kpiWithIp"), color: "var(--chart-2)" },
                  { key: "offline", label: t("mobilePos.withoutIp"), color: "var(--chart-1)" },
                ]}
                stacked
                height={240}
              />
            </ChartCard>
          ) : null}

          {permissions.canViewPosDevices && posDevices && activeTab !== "security" ? (
            <ChartCard
              title={t("mobilePos.chartActivityTitle")}
              description={t("mobilePos.chartActivityDesc")}
              action={
                <Link
                  href="/mobilepos/devices"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  {t("dashboard.viewDetails")} <ArrowUpRight className="size-3.5" />
                </Link>
              }
            >
              <ChartDonut
                data={[
                  { label: t("mobilePos.kpiWithIp"), value: posDevices.online, color: "var(--chart-2)" },
                  { label: t("mobilePos.withoutIp"), value: posDevices.offline, color: "var(--chart-1)" },
                ]}
                centerLabel={t("mobilePos.unitsCount")}
                height={240}
              />
            </ChartCard>
          ) : null}

          {/* Chart 3: Security Advisories Severity */}
          {permissions.canViewAdvisories && advisories && activeTab !== "operations" ? (
            <ChartCard
              title={t("dashboard.chartAdvisoriesTitle")}
              description={t("dashboard.chartAdvisoriesDesc")}
              action={
                <Link
                  href="/security"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  {t("dashboard.viewDetails")} <ArrowUpRight className="size-3.5" />
                </Link>
              }
            >
              <ChartBar
                data={[
                  { severity: t("advisories.severities.Critical"), count: advisories.critical },
                  { severity: t("advisories.severities.High"), count: advisories.high },
                  { severity: t("advisories.severities.Medium"), count: advisories.medium },
                  { severity: t("advisories.severities.Low"), count: advisories.low },
                ]}
                categoryKey="severity"
                series={[{ key: "count", label: t("dashboard.domains.advisories"), color: "var(--chart-1)" }]}
                height={240}
              />
            </ChartCard>
          ) : null}

          {/* Chart 4: Hyper-V Virtual Machine State */}
          {permissions.canViewHyperv && hyperv && activeTab !== "security" ? (
            <ChartCard
              title={t("dashboard.chartVmStatusTitle")}
              description={t("dashboard.chartVmStatusDesc")}
              action={
                <Link
                  href="/infrastructure"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  {t("dashboard.viewDetails")} <ArrowUpRight className="size-3.5" />
                </Link>
              }
            >
              <ChartBar
                data={localizedHypervByStatus}
                categoryKey="status"
                series={[{ key: "count", label: "VM", color: "var(--chart-2)" }]}
                height={240}
              />
            </ChartCard>
          ) : null}

          {/* Chart 5: Audit Trail Status Distribution */}
          {permissions.canViewAdminLogs && audit && activeTab !== "operations" ? (
            <ChartCard
              title={t("dashboard.chartAuditTitle")}
              description={t("dashboard.chartAuditDesc")}
              action={
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  {t("dashboard.viewDetails")} <ArrowUpRight className="size-3.5" />
                </Link>
              }
            >
              <ChartBar
                data={localizedAuditByStatus}
                categoryKey="status"
                series={[{ key: "count", label: t("admin.kpiAuditTotal"), color: "var(--chart-1)" }]}
                height={240}
              />
            </ChartCard>
          ) : null}

          {/* Fallback chart when user has zero or limited domain permissions */}
          {!permissions.canViewPosDevices &&
          !permissions.canViewAdvisories &&
          !permissions.canViewHyperv &&
          !permissions.canViewAdminLogs ? (
            <ChartCard
              title={t("dashboard.sessionOverviewTitle")}
              description={t("dashboard.sessionOverviewDesc")}
            >
              <ChartDonut
                data={[
                  {
                    label: t("dashboard.authorizedWorkspacesTitle"),
                    value: Math.max(1, authorizedModules.length),
                    color: "var(--chart-1)",
                  },
                ]}
                centerLabel={t("dashboard.authorizedModulesLabel")}
                height={240}
              />
            </ChartCard>
          ) : null}
        </motion.div>
      </AnimatePresence>

      {/* Secondary Row for Admins: Advisories + Services + Hyper-V + Audit quick panels */}
      {(permissions.canViewAdvisories && advisories && advisories.topRecent.length > 0) ||
      (permissions.canViewServiceStatus && serviceStatus && serviceStatus.services.length > 0) ? (
        <FadeIn delay={0.08}>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {permissions.canViewAdvisories && advisories ? (
              <section className="flex flex-col justify-between gap-4 rounded-xl bg-card p-4 text-card-foreground ring-1 ring-foreground/10">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold">
                        {t("dashboard.recentAdvisoriesTitle")}
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        {t("dashboard.recentAdvisoriesDesc")}
                      </p>
                    </div>
                    <Link
                      href="/security/advisories"
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      {t("dashboard.openAdvisories")} ({advisories.total}) <ArrowUpRight className="size-3.5" />
                    </Link>
                  </div>
                  <ul className="divide-y divide-border text-sm">
                    {advisories.topRecent.slice(0, 4).map((item) => (
                      <li key={`${item.source}-${item.id}`} className="flex items-start justify-between gap-3 py-2.5">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-semibold tabular-nums">
                              {item.id}
                            </span>
                            {item.isActivelyExploited ? (
                              <span className="rounded bg-destructive/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-destructive">
                                CISA KEV
                              </span>
                            ) : null}
                            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                              {item.severity === "Critical" ||
                              item.severity === "High" ||
                              item.severity === "Medium" ||
                              item.severity === "Low" ||
                              item.severity === "Unknown"
                                ? t(`advisories.severities.${item.severity}`)
                                : item.severity}
                            </span>
                          </div>
                          <p className="truncate text-xs text-muted-foreground">{item.title}</p>
                        </div>
                        <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                          {item.publishedAt.slice(0, 10)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            ) : null}

            {permissions.canViewServiceStatus && serviceStatus ? (
              <section className="flex flex-col justify-between gap-4 rounded-xl bg-card p-4 text-card-foreground ring-1 ring-foreground/10">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold">
                        {t("dashboard.cloudServicesTitle")}
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        {t("dashboard.cloudServicesDesc")}
                      </p>
                    </div>
                    <Link
                      href="/status"
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      {t("dashboard.openStatus")} <ArrowUpRight className="size-3.5" />
                    </Link>
                  </div>
                  <ul className="divide-y divide-border text-sm">
                    {sortedServices.slice(0, 5).map((svc) => {
                      const dotClass =
                        svc.health === "operational"
                          ? "bg-emerald-500"
                          : svc.health === "outage"
                            ? "bg-destructive"
                            : svc.health === "maintenance"
                              ? "bg-muted-foreground"
                              : "bg-amber-500";
                      const badgeClass =
                        svc.health === "operational"
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : svc.health === "outage"
                            ? "bg-destructive/10 text-destructive"
                            : svc.health === "maintenance"
                              ? "bg-muted text-muted-foreground"
                              : "bg-amber-500/10 text-amber-600 dark:text-amber-400";
                      const categoryLabel =
                        svc.category === "Microsoft Cloud & M365" ||
                        svc.category === "Cloud Infrastructure" ||
                        svc.category === "Developer & DevOps" ||
                        svc.category === "Network & Edge"
                          ? t(`status.categories.${svc.category}`)
                          : svc.category;
                      const healthText =
                        svc.health === "operational" ||
                        svc.health === "degraded" ||
                        svc.health === "outage" ||
                        svc.health === "maintenance" ||
                        svc.health === "unknown"
                          ? t(`status.healthLabels.${svc.health}`)
                          : svc.statusLabel;

                      return (
                        <li key={svc.id} className="flex items-center justify-between gap-3 py-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              aria-hidden="true"
                              className={cn("size-2 shrink-0 rounded-full", dotClass)}
                            />
                            <span className="truncate font-medium">{svc.name}</span>
                            <span className="hidden text-xs text-muted-foreground sm:inline">
                              · {categoryLabel}
                            </span>
                          </div>
                          <span
                            className={cn(
                              "shrink-0 rounded-md px-2 py-0.5 text-xs font-medium",
                              badgeClass
                            )}
                          >
                            {healthText}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </section>
            ) : null}
          </div>
        </FadeIn>
      ) : null}

      {/* Authorized Workspaces Directory Grid */}
      {authorizedModules.length > 0 ? (
        <FadeIn delay={0.12}>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                {t("dashboard.authorizedWorkspacesTitle")} ({authorizedModules.length})
              </h2>
            </div>
            <KpiGrid className="xl:grid-cols-3">
              {authorizedModules.map((mod) => (
                <Link
                  key={mod.id}
                  href={mod.href}
                  className="group flex flex-col justify-between gap-3 rounded-xl bg-card p-4 text-card-foreground ring-1 ring-foreground/10 transition-all hover:ring-primary/40"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <span className="text-[11px] font-medium uppercase tracking-wider text-primary">
                        {mod.category}
                      </span>
                      <h3 className="text-base font-semibold group-hover:text-primary">
                        {mod.title}
                      </h3>
                    </div>
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors group-hover:bg-primary/10 group-hover:text-primary">
                      {mod.icon}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">{mod.description}</p>
                  <div className="flex items-center justify-between border-t pt-2.5 text-xs">
                    <span className="text-muted-foreground">{mod.metricLabel}</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {mod.metricValue}
                    </span>
                  </div>
                </Link>
              ))}
            </KpiGrid>
          </div>
        </FadeIn>
      ) : null}
    </div>
  );
}

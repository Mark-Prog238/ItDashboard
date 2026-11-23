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
import type { DashboardOverviewData } from "../types";

export function DashboardOverviewClient({
  data,
}: {
  data: DashboardOverviewData;
}) {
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
        title: "POS Units",
        category: "Mobile POS",
        description: "Terminal fleet heartbeat, IP status, and VNC diagnostics.",
        href: "/mobilepos/devices",
        metricLabel: "Online / Total",
        metricValue: `${posDevices.online} / ${posDevices.total}`,
        icon: <Terminal className="size-4" />,
      });
    }
    if (permissions.canViewPosUsers && posUsers) {
      items.push({
        id: "pos-users",
        title: "POS Operators",
        category: "Mobile POS",
        description: "Registered field operators, credentials, and VAT records.",
        href: "/mobilepos/users",
        metricLabel: "Operators",
        metricValue: String(posUsers.total),
        icon: <Users className="size-4" />,
      });
    }
    if (permissions.canViewHyperv && hyperv) {
      items.push({
        id: "hyperv",
        title: "Hyper-V Inventory",
        category: "Infrastructure",
        description: "Physical Hyper-V hosts, virtual machines, and vCPU/RAM allocation.",
        href: "/infrastructure/hyperv",
        metricLabel: "Hosts / VMs",
        metricValue: `${hyperv.totalHosts} / ${hyperv.totalVms}`,
        icon: <Server className="size-4" />,
      });
    }
    if (permissions.canViewPrimopredaja) {
      items.push({
        id: "primopredaja",
        title: "Primopredaja",
        category: "Operations",
        description: "Generate official DOCX and PDF equipment handover records.",
        href: "/primopredaja",
        metricLabel: "Templates",
        metricValue: "DOCX & PDF",
        icon: <FileText className="size-4" />,
      });
    }
    if (permissions.canViewAdvisories && advisories) {
      items.push({
        id: "advisories",
        title: "Security Advisories",
        category: "Security",
        description: "Ubuntu USN notices, CISA KEV exploited CVEs, and NVD feeds.",
        href: "/security/advisories",
        metricLabel: "Critical / KEV",
        metricValue: `${advisories.critical} / ${advisories.kevCount}`,
        icon: <ShieldAlert className="size-4" />,
      });
    }
    if (permissions.canViewServiceStatus && serviceStatus) {
      items.push({
        id: "status",
        title: "Services Status",
        category: "Security & Status",
        description: "Live Microsoft 365, Azure, Cloudflare, GitHub, and Cloud status.",
        href: "/status",
        metricLabel: "Operational",
        metricValue: `${serviceStatus.operational} / ${serviceStatus.total}`,
        icon: <Activity className="size-4" />,
      });
    }
    if (permissions.canViewAdminLogs && audit) {
      items.push({
        id: "admin-logs",
        title: "Audit Logs & Maintenance",
        category: "Administration",
        description: "System audit trail, cache cleanup, log archiving, and backups.",
        href: "/admin/logs",
        metricLabel: "Recorded Events",
        metricValue: String(audit.total),
        icon: <ClipboardList className="size-4" />,
      });
    }

    return items;
  }, [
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
        domain: "POS Units",
        active: posDevices.online,
        attention: posDevices.offline,
      });
    }
    if (permissions.canViewPosUsers && posUsers) {
      rows.push({
        domain: "Operators",
        active: posUsers.withVat,
        attention: posUsers.withoutVat,
      });
    }
    if (permissions.canViewHyperv && hyperv) {
      rows.push({
        domain: "Hyper-V VMs",
        active: hyperv.runningVms,
        attention: hyperv.stoppedVms,
      });
    }
    if (permissions.canViewServiceStatus && serviceStatus) {
      rows.push({
        domain: "Services",
        active: serviceStatus.operational,
        attention: serviceStatus.degraded + serviceStatus.outage,
      });
    }
    if (permissions.canViewAdvisories && advisories) {
      rows.push({
        domain: "Advisories",
        active: advisories.low + advisories.medium,
        attention: advisories.critical + advisories.high,
      });
    }
    if (rows.length === 0) {
      rows.push({
        domain: "Account",
        active: 1,
        attention: 0,
      });
    }
    return rows;
  }, [
    permissions,
    posDevices,
    posUsers,
    hyperv,
    serviceStatus,
    advisories,
  ]);

  return (
    <div className="flex-1 w-full space-y-6 p-4 md:p-6">
      <FadeIn>
        <PageHeader
          eyebrow="Butan Plin IT Operations"
          title={`Welcome back, ${userName}`}
          description={`Signed in as ${userEmail} · ${authorizedModules.length} authorized module${authorizedModules.length === 1 ? "" : "s"} active across ${userGroupsCount} AD group${userGroupsCount === 1 ? "" : "s"}.`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="Dashboard view filter"
                className="inline-flex items-center rounded-lg border bg-muted/50 p-0.5 text-xs"
              >
                {(
                  [
                    { id: "all", label: "All Domains" },
                    { id: "operations", label: "Operations & Infra" },
                    { id: "security", label: "Security & Admin" },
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
                Customize Navbar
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
              Role-Scoped Operations Overview
            </span>
            <span className="hidden text-xs text-muted-foreground sm:inline">
              Only metrics and telemetry for your Active Directory permissions are queried and displayed.
            </span>
          </div>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            Synced {new Date(data.generatedAt).toLocaleTimeString("sl-SI", { hour: "2-digit", minute: "2-digit" })}
          </span>
        </div>
      </FadeIn>

      {/* KPI Strip — strictly scoped to authorized domains */}
      <Stagger className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {permissions.canViewPosDevices && posDevices ? (
          <StaggerItem>
            <KpiCard
              title="POS Units Online"
              value={`${posDevices.online} / ${posDevices.total}`}
              description={`${posDevices.offline} pending fiscalization sync`}
              icon={<Smartphone />}
              tone={posDevices.offline > 0 ? "warning" : "success"}
            />
          </StaggerItem>
        ) : null}

        {permissions.canViewPosUsers && posUsers ? (
          <StaggerItem>
            <KpiCard
              title="POS Operators"
              value={posUsers.total}
              description={`${posUsers.withVat} with configured VAT ID`}
              icon={<Users />}
              tone="brand"
            />
          </StaggerItem>
        ) : null}

        {permissions.canViewHyperv && hyperv ? (
          <StaggerItem>
            <KpiCard
              title="Hyper-V Virtual Fleet"
              value={`${hyperv.runningVms} / ${hyperv.totalVms}`}
              description={`Across ${hyperv.totalHosts} host${hyperv.totalHosts === 1 ? "" : "s"} · ${hyperv.allocatedVcpu} vCPU / ${hyperv.allocatedRamGb} GB RAM`}
              icon={<Server />}
              tone="default"
            />
          </StaggerItem>
        ) : null}

        {permissions.canViewAdvisories && advisories ? (
          <StaggerItem>
            <KpiCard
              title="Critical & High Advisories"
              value={advisories.critical + advisories.high}
              description={`${advisories.kevCount} CISA KEV actively exploited · ${advisories.ubuntuCount} Ubuntu USN`}
              icon={<AlertTriangle />}
              tone={advisories.critical > 0 ? "danger" : "warning"}
            />
          </StaggerItem>
        ) : null}

        {permissions.canViewServiceStatus && serviceStatus ? (
          <StaggerItem>
            <KpiCard
              title="Monitored Cloud Services"
              value={`${serviceStatus.operational} / ${serviceStatus.total}`}
              description={
                serviceStatus.activeIncidents > 0
                  ? `${serviceStatus.activeIncidents} active upstream incident(s)`
                  : "All monitored feeds operational"
              }
              icon={<CheckCircle2 />}
              tone={serviceStatus.activeIncidents > 0 ? "warning" : "success"}
            />
          </StaggerItem>
        ) : null}

        {permissions.canViewAdminLogs && audit ? (
          <StaggerItem>
            <KpiCard
              title="Audit Trail Events"
              value={audit.total}
              description={`${audit.recentSuccess} success · ${audit.recentDenied} denied · ${audit.recentFailureOrError} errors`}
              icon={<Shield />}
              tone={audit.recentDenied > 0 ? "warning" : "default"}
            />
          </StaggerItem>
        ) : null}

        {authorizedModules.length === 0 ? (
          <StaggerItem className="sm:col-span-2 xl:col-span-4">
            <KpiCard
              title="Active Session"
              value={userName}
              description="No domain AD groups are assigned to your account yet. Contact Butan Plin IT Administration to request module access, or customize your personal links in Navbar Settings."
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
            title="Authorized Domain Health Summary"
            description="Healthy / active resources vs items requiring attention across your authorized modules"
          >
            <ChartBar
              data={crossDomainChartData}
              categoryKey="domain"
              series={[
                { key: "active", label: "Operational / Active", color: "var(--chart-2)" },
                { key: "attention", label: "Offline / Attention", color: "var(--chart-1)" },
              ]}
              height={240}
            />
          </ChartCard>

          {/* Chart 2: Mobile POS Units by Premise + Online Donut */}
          {permissions.canViewPosDevices && posDevices && activeTab !== "security" ? (
            <ChartCard
              title="Mobile POS Units by Business Premise"
              description="Online vs fiscalization-offline terminals per premise"
              action={
                <Link
                  href="/mobilepos"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  POS Dashboard <ArrowUpRight className="size-3.5" />
                </Link>
              }
            >
              <ChartBar
                data={
                  posDevices.byPremise.length > 0
                    ? posDevices.byPremise
                    : [{ premise: "All Units", online: posDevices.online, offline: posDevices.offline }]
                }
                categoryKey="premise"
                series={[
                  { key: "online", label: "Online", color: "var(--chart-2)" },
                  { key: "offline", label: "Offline", color: "var(--chart-1)" },
                ]}
                stacked
                height={240}
              />
            </ChartCard>
          ) : null}

          {permissions.canViewPosDevices && posDevices && activeTab !== "security" ? (
            <ChartCard
              title="POS Fleet Availability Ratio"
              description="Live IP heartbeat vs offline fiscalization terminals"
              action={
                <Link
                  href="/mobilepos/devices"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  POS Units <ArrowUpRight className="size-3.5" />
                </Link>
              }
            >
              <ChartDonut
                data={[
                  { label: "Online", value: posDevices.online, color: "var(--chart-2)" },
                  { label: "Offline", value: posDevices.offline, color: "var(--chart-1)" },
                ]}
                centerLabel="terminals"
                height={240}
              />
            </ChartCard>
          ) : null}

          {/* Chart 3: Security Advisories Severity */}
          {permissions.canViewAdvisories && advisories && activeTab !== "operations" ? (
            <ChartCard
              title="Security Advisories by Severity"
              description="Distribution across Ubuntu USN, CISA KEV, and NVD feeds"
              action={
                <Link
                  href="/security"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  Security Dashboard <ArrowUpRight className="size-3.5" />
                </Link>
              }
            >
              <ChartBar
                data={[
                  { severity: "Critical", count: advisories.critical },
                  { severity: "High", count: advisories.high },
                  { severity: "Medium", count: advisories.medium },
                  { severity: "Low", count: advisories.low },
                ]}
                categoryKey="severity"
                series={[{ key: "count", label: "Advisories", color: "var(--chart-1)" }]}
                height={240}
              />
            </ChartCard>
          ) : null}

          {/* Chart 4: Hyper-V Virtual Machine State */}
          {permissions.canViewHyperv && hyperv && activeTab !== "security" ? (
            <ChartCard
              title="Hyper-V Virtual Machine State"
              description="Current lifecycle distribution across managed Hyper-V hosts"
              action={
                <Link
                  href="/infrastructure"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  Infrastructure <ArrowUpRight className="size-3.5" />
                </Link>
              }
            >
              <ChartBar
                data={hyperv.byStatus}
                categoryKey="status"
                series={[{ key: "count", label: "VMs", color: "var(--chart-2)" }]}
                height={240}
              />
            </ChartCard>
          ) : null}

          {/* Chart 5: Audit Trail Status Distribution */}
          {permissions.canViewAdminLogs && audit && activeTab !== "operations" ? (
            <ChartCard
              title="Audit Log Outcome Breakdown"
              description="Recorded system and authorization events by status"
              action={
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  Admin Analytics <ArrowUpRight className="size-3.5" />
                </Link>
              }
            >
              <ChartBar
                data={audit.byStatus}
                categoryKey="status"
                series={[{ key: "count", label: "Events", color: "var(--chart-1)" }]}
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
              title="Session Permission Overview"
              description="Active Directory authorization status for your current session"
            >
              <ChartDonut
                data={[
                  {
                    label: "Authorized Modules",
                    value: Math.max(1, authorizedModules.length),
                    color: "var(--chart-1)",
                  },
                ]}
                centerLabel="modules"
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
                      <h2 className="text-sm font-semibold">Latest Threat Advisories & Exploits</h2>
                      <p className="text-xs text-muted-foreground">
                        Most recent Ubuntu Security Notices and CISA KEV vulnerabilities
                      </p>
                    </div>
                    <Link
                      href="/security/advisories"
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      View all ({advisories.total}) <ArrowUpRight className="size-3.5" />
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
                              {item.severity}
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
                      <h2 className="text-sm font-semibold">Microsoft & Core Cloud Status</h2>
                      <p className="text-xs text-muted-foreground">
                        Live operational status across monitored external providers
                      </p>
                    </div>
                    <Link
                      href="/status"
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      Status Matrix <ArrowUpRight className="size-3.5" />
                    </Link>
                  </div>
                  <ul className="divide-y divide-border text-sm">
                    {serviceStatus.services.slice(0, 5).map((svc) => {
                      const isOk = svc.health === "operational";
                      return (
                        <li key={svc.id} className="flex items-center justify-between gap-3 py-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              aria-hidden="true"
                              className={cn(
                                "size-2 shrink-0 rounded-full",
                                isOk ? "bg-emerald-500" : "bg-amber-500"
                              )}
                            />
                            <span className="truncate font-medium">{svc.name}</span>
                            <span className="hidden text-xs text-muted-foreground sm:inline">
                              · {svc.category}
                            </span>
                          </div>
                          <span
                            className={cn(
                              "shrink-0 rounded-md px-2 py-0.5 text-xs font-medium",
                              isOk
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                            )}
                          >
                            {svc.statusLabel}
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
                Authorized Workspaces ({authorizedModules.length})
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

import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n/translate";
import {
  getCachedSession,
  getCachedUserGroups,
  hasGroupsPermission,
} from "@/features/auth/functions/auth-ldap-helper";
import { getMobilePosSummary } from "@/features/pos-devices/queries/pos-summary";
import { getSecurityAdvisories } from "@/features/security-advisories/queries/advisories-queries";
import { getServicesStatus } from "@/features/service-status/queries/status-queries";
import { getHypervInventory } from "@/features/hyperv/queries/hyperv-queries";
import { getAdminAuditStats } from "@/features/admin-logs/queries/admin-stats-queries";
import { DashboardOverviewClient } from "@/features/dashboard/components/dashboard-overview-client";
import type {
  DashboardAdvisoriesSummary,
  DashboardAuditSummary,
  DashboardHypervSummary,
  DashboardOverviewData,
  DashboardPermissions,
  DashboardPosDevicesSummary,
  DashboardPosUsersSummary,
  DashboardServiceStatusSummary,
} from "@/features/dashboard/types";
import { Skeleton } from "@/components/ui/skeleton";

function DashboardSkeleton() {
  return (
    <div className="flex-1 w-full space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-3 w-36" />
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-80" />
        </div>
        <Skeleton className="h-8 w-44" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Skeleton className="h-72 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    </div>
  );
}

async function DashboardOverviewContent() {
  const [session, locale] = await Promise.all([
    getCachedSession(),
    getServerLocale(),
  ]);
  if (!session?.user?.id) {
    redirect("/");
  }
  const t = createTranslator(locale);

  const groups = (await getCachedUserGroups(session.user.id)) ?? [];

  const permissions: DashboardPermissions = {
    canViewPosDevices: hasGroupsPermission("MOBILE_POS_DEVICES_VIEW", groups),
    canViewPosUsers: hasGroupsPermission("MOBILE_POS_USERS_VIEW", groups),
    canViewPrimopredaja: hasGroupsPermission("PRIMOPREDAJA_VIEW", groups),
    canViewAdvisories: hasGroupsPermission("SECURITY_ADVISORIES_VIEW", groups),
    canViewServiceStatus: hasGroupsPermission("SERVICES_STATUS_VIEW", groups),
    canViewHyperv: hasGroupsPermission("HYPERV_VIEW", groups),
    canViewAdminLogs: hasGroupsPermission("ADMIN_LOGS_VIEW", groups),
  };

  // Strictly query ONLY the domains the signed-in user is authorized to view
  const [posSummary, advisoriesRes, statusRes, hypervRes, auditRes] =
    await Promise.all([
      permissions.canViewPosDevices || permissions.canViewPosUsers
        ? getMobilePosSummary({
            canViewDevices: permissions.canViewPosDevices,
            canViewUsers: permissions.canViewPosUsers,
            locale,
          }).catch(() => null)
        : Promise.resolve(null),
      permissions.canViewAdvisories
        ? getSecurityAdvisories().catch(() => null)
        : Promise.resolve(null),
      permissions.canViewServiceStatus
        ? getServicesStatus().catch(() => null)
        : Promise.resolve(null),
      permissions.canViewHyperv
        ? getHypervInventory().catch(() => null)
        : Promise.resolve(null),
      permissions.canViewAdminLogs
        ? getAdminAuditStats(14).catch(() => null)
        : Promise.resolve(null),
    ]);

  let posDevices: DashboardPosDevicesSummary | undefined;
  if (permissions.canViewPosDevices && posSummary) {
    posDevices = {
      total: posSummary.totalDevices,
      online: posSummary.onlineDevices,
      offline: posSummary.offlineDevices,
      distinctPremises: posSummary.distinctPremises,
      byPremise: posSummary.premiseBreakdown.map((b) => ({
        premise: b.premise,
        online: b.online,
        offline: b.offline,
      })),
    };
  }

  let posUsers: DashboardPosUsersSummary | undefined;
  if (permissions.canViewPosUsers && posSummary) {
    posUsers = {
      total: posSummary.totalUsers,
      withVat: posSummary.usersWithVat,
      withoutVat: Math.max(0, posSummary.totalUsers - posSummary.usersWithVat),
      withEmail: posSummary.usersWithEmail,
    };
  }

  let advisories: DashboardAdvisoriesSummary | undefined;
  if (permissions.canViewAdvisories && advisoriesRes) {
    advisories = {
      total: advisoriesRes.summary.total,
      critical: advisoriesRes.summary.critical,
      high: advisoriesRes.summary.high,
      medium: advisoriesRes.summary.medium,
      low: advisoriesRes.summary.low,
      kevCount: advisoriesRes.summary.kevCount,
      ubuntuCount: advisoriesRes.summary.ubuntuCount,
      topRecent: advisoriesRes.advisories.slice(0, 5).map((a) => ({
        id: a.id,
        title: a.title,
        severity: a.severity,
        source: a.source,
        publishedAt: a.publishedAt,
        isActivelyExploited: a.isActivelyExploited,
      })),
    };
  }

  let serviceStatus: DashboardServiceStatusSummary | undefined;
  if (permissions.canViewServiceStatus && statusRes) {
    serviceStatus = {
      total: statusRes.summary.total,
      operational: statusRes.summary.operational,
      degraded: statusRes.summary.degraded,
      outage: statusRes.summary.outage,
      maintenance: statusRes.summary.maintenance,
      unknown: statusRes.summary.unknown,
      activeIncidents: statusRes.summary.activeIncidents,
      services: statusRes.services.map((s) => ({
        id: s.id,
        name: s.name,
        category: s.category,
        health: s.health,
        statusLabel: s.statusLabel,
      })),
    };
  }

  let hyperv: DashboardHypervSummary | undefined;
  if (permissions.canViewHyperv && hypervRes) {
    hyperv = {
      totalHosts: hypervRes.summary.totalHosts,
      onlineHosts: hypervRes.summary.onlineHosts,
      totalVms: hypervRes.summary.totalVms,
      runningVms: hypervRes.summary.runningVms,
      stoppedVms: hypervRes.summary.stoppedVms,
      allocatedVcpu: hypervRes.summary.allocatedVcpu,
      allocatedRamGb: hypervRes.summary.allocatedRamGb,
      byStatus: [
        { status: "running", count: hypervRes.summary.runningVms },
        { status: "stopped", count: hypervRes.summary.stoppedVms },
        { status: "paused", count: hypervRes.summary.pausedVms },
        { status: "maintenance", count: hypervRes.summary.maintenanceVms },
        { status: "decommissioned", count: hypervRes.summary.decommissionedVms },
      ],
    };
  }

  let audit: DashboardAuditSummary | undefined;
  if (permissions.canViewAdminLogs && auditRes) {
    const recentSuccess7d = auditRes.dailySeries
      .slice(-7)
      .reduce((acc, point) => acc + point.success, 0);
    audit = {
      total: auditRes.totalActive,
      recentSuccess: recentSuccess7d,
      recentDenied: auditRes.deniedLast7d,
      recentFailureOrError: auditRes.failureOrErrorLast7d,
      byStatus: auditRes.statusBreakdown.map((b) => ({
        status: b.status,
        count: b.count,
      })),
    };
  }

  const data: DashboardOverviewData = {
    userName: session.user.name || session.user.email || t("dashboard.operatorFallback"),
    userEmail: session.user.email || "",
    userGroupsCount: groups.length,
    permissions,
    posDevices,
    posUsers,
    advisories,
    serviceStatus,
    hyperv,
    audit,
    generatedAt: new Date().toISOString(),
  };

  return <DashboardOverviewClient data={data} />;
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardOverviewContent />
    </Suspense>
  );
}

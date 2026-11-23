import type { DonutSlice } from "@/components/charts/charts";
import { allDevicesData } from "@/features/pos-devices/queries/valkire-device-queries";
import { allUsersData } from "@/features/pos-users/queries/valkire-user-queries";

export interface MobilePosSummaryOptions {
  canViewDevices?: boolean;
  canViewUsers?: boolean;
}

export interface MobilePosPremiseBucket {
  premise: string;
  online: number;
  offline: number;
  total: number;
  [key: string]: string | number;
}

export interface MobilePosOperatorBucket {
  category: string;
  count: number;
  [key: string]: string | number;
}

export interface MobilePosSummary {
  canViewDevices: boolean;
  canViewUsers: boolean;
  totalDevices: number;
  onlineDevices: number;
  offlineDevices: number;
  distinctPremises: number;
  totalUsers: number;
  usersWithVat: number;
  usersCompleteProfile: number;
  usersWithWebAccess: number;
  deviceStatusSlices: DonutSlice[];
  deviceStatusBars: Array<{ status: string; count: number }>;
  premiseBreakdown: MobilePosPremiseBucket[];
  operatorBreakdown: MobilePosOperatorBucket[];
}

/**
 * Aggregated Mobile POS summary for `/mobilepos` and `/dashboard`.
 * Strictly queries ONLY the domains for which the caller is authorized
 * (`canViewDevices` / `canViewUsers`), and always returns non-empty chart
 * arrays so Recharts renders valid SVG surfaces even on empty datasets.
 */
export async function getMobilePosSummary(
  options: MobilePosSummaryOptions = {}
): Promise<MobilePosSummary> {
  const canViewDevices = options.canViewDevices ?? true;
  const canViewUsers = options.canViewUsers ?? true;

  const [devices, users] = await Promise.all([
    canViewDevices ? allDevicesData() : Promise.resolve([]),
    canViewUsers ? allUsersData() : Promise.resolve([]),
  ]);

  const totalDevices = devices.length;
  const onlineDevices = devices.filter((d) =>
    Boolean(d.PosCurrentIPV4 && String(d.PosCurrentIPV4).trim().length > 0)
  ).length;
  const offlineDevices = Math.max(0, totalDevices - onlineDevices);

  const premiseMap = new Map<string, { online: number; offline: number }>();
  for (const d of devices) {
    const key =
      d.FiscBusinessPremiseID && String(d.FiscBusinessPremiseID).trim()
        ? String(d.FiscBusinessPremiseID).trim()
        : "Unassigned";
    const isOnline = Boolean(
      d.PosCurrentIPV4 && String(d.PosCurrentIPV4).trim().length > 0
    );
    const prev = premiseMap.get(key) ?? { online: 0, offline: 0 };
    if (isOnline) {
      prev.online += 1;
    } else {
      prev.offline += 1;
    }
    premiseMap.set(key, prev);
  }

  const premiseBreakdown: MobilePosPremiseBucket[] =
    premiseMap.size > 0
      ? Array.from(premiseMap.entries())
          .map(([premise, counts]) => ({
            premise,
            online: counts.online,
            offline: counts.offline,
            total: counts.online + counts.offline,
          }))
          .sort((a, b) => b.total - a.total)
          .slice(0, 8)
      : [
          {
            premise: "No units yet",
            online: 0,
            offline: 0,
            total: 0,
          },
        ];

  const totalUsers = users.length;
  const usersWithVat = users.filter((u) =>
    Boolean(u.VAT && String(u.VAT).trim().length > 0)
  ).length;
  const usersCompleteProfile = users.filter(
    (u) =>
      Boolean(u.FirstName && String(u.FirstName).trim()) &&
      Boolean(u.LastName && String(u.LastName).trim()) &&
      Boolean(u.Username && String(u.Username).trim()) &&
      Boolean(u.VAT && String(u.VAT).trim())
  ).length;
  const usersWithWebAccess = users.filter(
    (u) => Number(u.WebAccess) === 1
  ).length;

  const deviceStatusSlices: DonutSlice[] = [
    {
      label: "Online (Active IPv4)",
      value: onlineDevices,
      color: "var(--chart-2)",
    },
    {
      label: "Fiscalization Offline",
      value: offlineDevices,
      color: "var(--chart-1)",
    },
  ];

  const deviceStatusBars = [
    { status: "Online IPv4", count: onlineDevices },
    { status: "Offline / Idle", count: offlineDevices },
  ];

  const operatorBreakdown: MobilePosOperatorBucket[] = [
    { category: "Total Operators", count: totalUsers },
    { category: "VAT Configured", count: usersWithVat },
    { category: "Complete Profile", count: usersCompleteProfile },
    {
      category: "Missing VAT",
      count: Math.max(0, totalUsers - usersWithVat),
    },
  ];

  return {
    canViewDevices,
    canViewUsers,
    totalDevices,
    onlineDevices,
    offlineDevices,
    distinctPremises: premiseMap.size,
    totalUsers,
    usersWithVat,
    usersCompleteProfile,
    usersWithWebAccess,
    deviceStatusSlices,
    deviceStatusBars,
    premiseBreakdown,
    operatorBreakdown,
  };
}

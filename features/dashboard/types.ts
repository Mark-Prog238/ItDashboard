export interface DashboardPermissions {
  canViewPosDevices: boolean;
  canViewPosUsers: boolean;
  canViewPrimopredaja: boolean;
  canViewAdvisories: boolean;
  canViewServiceStatus: boolean;
  canViewHyperv: boolean;
  canViewAdminLogs: boolean;
}

export interface DashboardPosDevicesSummary {
  total: number;
  online: number;
  offline: number;
  distinctPremises: number;
  byPremise: { premise: string; online: number; offline: number }[];
}

export interface DashboardPosUsersSummary {
  total: number;
  withVat: number;
  withoutVat: number;
  withEmail: number;
}

export interface DashboardAdvisoriesSummary {
  total: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  kevCount: number;
  ubuntuCount: number;
  topRecent: {
    id: string;
    title: string;
    severity: string;
    source: string;
    publishedAt: string;
    isActivelyExploited: boolean;
  }[];
}

export interface DashboardServiceStatusSummary {
  total: number;
  operational: number;
  degraded: number;
  outage: number;
  maintenance: number;
  unknown: number;
  activeIncidents: number;
  services: {
    id: string;
    name: string;
    category: string;
    health: "operational" | "degraded" | "outage" | "maintenance" | "unknown";
    statusLabel: string;
  }[];
}

export interface DashboardHypervSummary {
  totalHosts: number;
  onlineHosts: number;
  totalVms: number;
  runningVms: number;
  stoppedVms: number;
  allocatedVcpu: number;
  allocatedRamGb: number;
  byStatus: { status: string; count: number }[];
}

export interface DashboardAuditSummary {
  total: number;
  recentSuccess: number;
  recentDenied: number;
  recentFailureOrError: number;
  byStatus: { status: string; count: number }[];
}

export interface DashboardOverviewData {
  userName: string;
  userEmail: string;
  userGroupsCount: number;
  permissions: DashboardPermissions;
  posDevices?: DashboardPosDevicesSummary;
  posUsers?: DashboardPosUsersSummary;
  advisories?: DashboardAdvisoriesSummary;
  serviceStatus?: DashboardServiceStatusSummary;
  hyperv?: DashboardHypervSummary;
  audit?: DashboardAuditSummary;
  generatedAt: string;
}

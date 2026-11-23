export type ServiceHealthLevel =
  | "operational"
  | "degraded"
  | "outage"
  | "maintenance"
  | "unknown";

export type ServiceCategory =
  | "Microsoft Cloud & M365"
  | "Network & Edge"
  | "Developer & DevOps"
  | "Cloud Infrastructure";

export interface ServiceIncident {
  id: string;
  title: string;
  status: string;
  impact: string;
  summary: string;
  updatedAt: string;
  url: string | null;
}

export interface ServiceStatusItem {
  id: string;
  name: string;
  category: ServiceCategory;
  provider: string;
  health: ServiceHealthLevel;
  statusLabel: string;
  activeIncidentsCount: number;
  incidents: ServiceIncident[];
  lastCheckedAt: string;
  lastUpdatedAt: string | null;
  sourceUrl: string;
  error?: string;
}

export interface ServicesStatusResult {
  services: ServiceStatusItem[];
  summary: {
    total: number;
    operational: number;
    degraded: number;
    outage: number;
    maintenance: number;
    unknown: number;
    activeIncidents: number;
    overallHealth: ServiceHealthLevel;
  };
  fetchedAt: string;
}

export type ServiceParserKind =
  | "microsoft-post"
  | "microsoft-workloads"
  | "microsoft-azure-rss"
  | "azure-devops"
  | "statuspage-v2"
  | "google-cloud";

export interface ServiceFeedDefinition {
  id: string;
  name: string;
  category: ServiceCategory;
  provider: string;
  feedUrl: string;
  secondaryFeedUrl?: string;
  sourceUrl: string;
  parserKind: ServiceParserKind;
}

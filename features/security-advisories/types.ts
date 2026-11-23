export type AdvisorySeverity =
  | "Critical"
  | "High"
  | "Medium"
  | "Low"
  | "Unknown";

export type AdvisorySource = "ubuntu-usn" | "cisa-kev" | "nvd-cve";

export interface SecurityAdvisory {
  id: string;
  source: AdvisorySource;
  title: string;
  summary: string;
  severity: AdvisorySeverity;
  cvssScore: number | null;
  isActivelyExploited: boolean;
  affectedProducts: string[];
  publishedAt: string;
  referenceUrl: string | null;
}

export interface AdvisorySourceStatus {
  source: AdvisorySource;
  label: string;
  ok: boolean;
  count: number;
  error?: string;
  checkedAt: string;
}

export interface SecurityAdvisoriesResult {
  advisories: SecurityAdvisory[];
  sources: AdvisorySourceStatus[];
  summary: {
    total: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
    unknown: number;
    kevCount: number;
    ubuntuCount: number;
    cisaCount: number;
    nvdCount: number;
  };
  fetchedAt: string;
}

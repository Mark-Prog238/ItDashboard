import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import {
  BoundedTtlCache,
  CACHE_TAGS,
  registerBoundedCache,
} from "@/lib/cache-tags";
import { createChildLogger } from "@/lib/logger";
import type {
  AdvisorySeverity,
  AdvisorySource,
  AdvisorySourceStatus,
  SecurityAdvisoriesResult,
  SecurityAdvisory,
} from "../types";

const log = createChildLogger("security-advisories");

const UBUNTU_USN_URL = "https://ubuntu.com/security/notices.json?limit=30";
const CISA_KEV_URL =
  "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json";

function buildNvdCveUrl(nowMs = Date.now()): string {
  const end = new Date(nowMs);
  const start = new Date(nowMs - 30 * 24 * 60 * 60 * 1000);
  const params = new URLSearchParams({
    resultsPerPage: "25",
    pubStartDate: start.toISOString(),
    pubEndDate: end.toISOString(),
  });
  return `https://services.nvd.nist.gov/rest/json/cves/2.0?${params.toString()}`;
}

const ALLOWED_FEED_HOSTS = new Set<string>([
  "ubuntu.com",
  "www.cisa.gov",
  "services.nvd.nist.gov",
]);

const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 8000;

interface CachedSourceSnapshot {
  items: SecurityAdvisory[];
  kevIds?: string[];
  capturedAt: string;
}

const sourceFallbackCache = registerBoundedCache(
  new BoundedTtlCache<AdvisorySource, CachedSourceSnapshot>({
    maxEntries: 6,
    ttlMs: 60 * 60 * 1000,
  }),
);

export function validateAllowlistedAdvisoryFeedUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid advisory feed URL.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("Advisory feed URL must use https://.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("Advisory feed URL must not include credentials.");
  }
  if (parsed.port && parsed.port !== "443") {
    throw new Error("Advisory feed URL must use port 443.");
  }
  if (!ALLOWED_FEED_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(`Disallowed advisory feed host: ${parsed.hostname}`);
  }
  return parsed;
}

export function toSafeHttpsUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("https://")) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function normalizeIsoDate(raw: unknown, fallbackIso: string): string {
  if (typeof raw !== "string" || !raw.trim()) return fallbackIso;
  const d = new Date(raw.trim());
  if (Number.isNaN(d.getTime())) return fallbackIso;
  return d.toISOString();
}

function mapCvssOrPriorityToSeverity(
  score: number | null,
  rawSeverity?: string | null,
): AdvisorySeverity {
  if (rawSeverity) {
    const upper = rawSeverity.trim().toUpperCase();
    if (upper === "CRITICAL") return "Critical";
    if (upper === "HIGH") return "High";
    if (upper === "MEDIUM" || upper === "MODERATE") return "Medium";
    if (upper === "LOW" || upper === "NEGLIGIBLE") return "Low";
  }
  if (score !== null && Number.isFinite(score)) {
    if (score >= 9.0) return "Critical";
    if (score >= 7.0) return "High";
    if (score >= 4.0) return "Medium";
    if (score > 0) return "Low";
  }
  return "Unknown";
}

function inferUbuntuSeverity(
  priority: string | undefined,
  title: string,
  summary: string,
): AdvisorySeverity {
  if (priority) {
    const mapped = mapCvssOrPriorityToSeverity(null, priority);
    if (mapped !== "Unknown") return mapped;
  }
  const combined = `${title} ${summary}`.toLowerCase();
  if (
    combined.includes("critical") ||
    combined.includes("remote code execution") ||
    combined.includes("arbitrary code")
  ) {
    return "Critical";
  }
  if (
    combined.includes("kernel") ||
    combined.includes("elevation of privilege") ||
    combined.includes("privilege escalation") ||
    combined.includes("multiple security issues")
  ) {
    return "High";
  }
  if (
    combined.includes("denial of service") ||
    combined.includes("regression") ||
    combined.includes("information disclosure")
  ) {
    return "Medium";
  }
  return "Low";
}

async function readResponseTextWithLimit(
  response: Response,
  maxBytes: number,
): Promise<string> {
  const contentLengthHeader = response.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredBytes = Number(contentLengthHeader);
    if (Number.isFinite(declaredBytes) && declaredBytes > maxBytes) {
      throw new Error(`Response exceeded ${maxBytes} byte limit.`);
    }
  }

  if (!response.body) {
    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > maxBytes) {
      throw new Error(`Response exceeded ${maxBytes} byte limit.`);
    }
    return text;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error(`Response exceeded ${maxBytes} byte limit.`);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8").decode(merged);
}

async function fetchAllowlistedJson(rawUrl: string): Promise<unknown> {
  const safeUrl = validateAllowlistedAdvisoryFeedUrl(rawUrl);
  const response = await fetch(safeUrl.toString(), {
    method: "GET",
    headers: {
      Accept: "application/json",
      "User-Agent": "ButanPlin-IT-Dashboard/1.0",
    },
    redirect: "error",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} from ${safeUrl.hostname}`);
  }

  const text = await readResponseTextWithLimit(response, MAX_RESPONSE_BYTES);
  return JSON.parse(text) as unknown;
}

const ubuntuNoticeSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().optional(),
    summary: z.string().optional(),
    description: z.string().optional(),
    published: z.string().optional(),
    priority: z.string().optional(),
    cves_ids: z.array(z.string()).optional(),
    release_packages: z.record(z.string(), z.unknown()).optional(),
    references: z.array(z.string()).optional(),
  })
  .loose();

function parseUbuntuNotices(
  payload: unknown,
  fallbackIso: string,
): SecurityAdvisory[] {
  const root =
    payload && typeof payload === "object"
      ? (payload as Record<string, unknown>)
      : {};
  const rawNotices = Array.isArray(root.notices)
    ? root.notices
    : Array.isArray(payload)
      ? payload
      : [];

  const items: SecurityAdvisory[] = [];
  for (const rawItem of rawNotices.slice(0, 35)) {
    const parsed = ubuntuNoticeSchema.safeParse(rawItem);
    if (!parsed.success) continue;
    const notice = parsed.data;

    const title = notice.title?.trim() || `${notice.id} Ubuntu Security Notice`;
    const summaryText =
      notice.summary?.trim() ||
      notice.description?.trim().slice(0, 280) ||
      "Ubuntu security update addressing package vulnerabilities.";

    const pkgSet = new Set<string>();
    if (
      notice.release_packages &&
      typeof notice.release_packages === "object"
    ) {
      for (const pkgList of Object.values(notice.release_packages)) {
        if (!Array.isArray(pkgList)) continue;
        for (const entry of pkgList) {
          if (entry && typeof entry === "object" && "name" in entry) {
            const nameVal = (entry as { name?: unknown }).name;
            if (typeof nameVal === "string" && nameVal.trim()) {
              pkgSet.add(nameVal.trim());
            }
          }
        }
      }
    }
    if (Array.isArray(notice.cves_ids)) {
      for (const cveId of notice.cves_ids.slice(0, 5)) {
        if (typeof cveId === "string" && cveId.trim()) {
          pkgSet.add(cveId.trim());
        }
      }
    }

    const firstSafeRef =
      (notice.references ?? [])
        .map((r) => toSafeHttpsUrl(r))
        .find((r): r is string => r !== null) ??
      toSafeHttpsUrl(
        `https://ubuntu.com/security/notices/${encodeURIComponent(notice.id)}`,
      );

    items.push({
      id: notice.id.trim(),
      source: "ubuntu-usn",
      title,
      summary: summaryText,
      severity: inferUbuntuSeverity(notice.priority, title, summaryText),
      cvssScore: null,
      isActivelyExploited: false,
      affectedProducts:
        pkgSet.size > 0 ? Array.from(pkgSet).slice(0, 8) : ["Ubuntu Linux"],
      publishedAt: normalizeIsoDate(notice.published, fallbackIso),
      referenceUrl: firstSafeRef,
    });
  }

  return items;
}

const cisaKevItemSchema = z
  .object({
    cveID: z.string().min(1),
    vendorProject: z.string().optional(),
    product: z.string().optional(),
    vulnerabilityName: z.string().optional(),
    dateAdded: z.string().optional(),
    shortDescription: z.string().optional(),
    requiredAction: z.string().optional(),
    knownRansomwareCampaignUse: z.string().optional(),
  })
  .loose();

function extractCisaKevIds(payload: unknown): string[] {
  const root =
    payload && typeof payload === "object"
      ? (payload as Record<string, unknown>)
      : {};
  const rawVulns = Array.isArray(root.vulnerabilities)
    ? root.vulnerabilities
    : [];
  const ids: string[] = [];
  for (const raw of rawVulns) {
    if (raw && typeof raw === "object" && "cveID" in raw) {
      const cveId = (raw as { cveID?: unknown }).cveID;
      if (typeof cveId === "string" && cveId.trim()) {
        ids.push(cveId.trim().toUpperCase());
      }
    }
  }
  return ids;
}

function parseCisaKev(
  payload: unknown,
  fallbackIso: string,
): SecurityAdvisory[] {
  const root =
    payload && typeof payload === "object"
      ? (payload as Record<string, unknown>)
      : {};
  const rawVulns = Array.isArray(root.vulnerabilities)
    ? root.vulnerabilities
    : [];

  const sorted = [...rawVulns].sort((a, b) => {
    const da =
      a && typeof a === "object" && "dateAdded" in a
        ? String((a as { dateAdded?: unknown }).dateAdded ?? "")
        : "";
    const db =
      b && typeof b === "object" && "dateAdded" in b
        ? String((b as { dateAdded?: unknown }).dateAdded ?? "")
        : "";
    return db.localeCompare(da);
  });

  const items: SecurityAdvisory[] = [];
  for (const rawItem of sorted.slice(0, 25)) {
    const parsed = cisaKevItemSchema.safeParse(rawItem);
    if (!parsed.success) continue;
    const item = parsed.data;
    const cveId = item.cveID.trim();
    const isRansomware =
      item.knownRansomwareCampaignUse?.trim().toLowerCase() === "known";

    const affected: string[] = [];
    const vendorProduct = [item.vendorProject?.trim(), item.product?.trim()]
      .filter(Boolean)
      .join(" ");
    if (vendorProduct) affected.push(vendorProduct);
    if (isRansomware) affected.push("Ransomware Campaign");

    items.push({
      id: cveId,
      source: "cisa-kev",
      title:
        item.vulnerabilityName?.trim() ||
        `${cveId} Known Exploited Vulnerability`,
      summary:
        item.shortDescription?.trim() ||
        item.requiredAction?.trim() ||
        "Actively exploited vulnerability listed in CISA KEV catalog.",
      severity: isRansomware ? "Critical" : "High",
      cvssScore: null,
      isActivelyExploited: true,
      affectedProducts: affected.length > 0 ? affected : ["Enterprise Systems"],
      publishedAt: normalizeIsoDate(item.dateAdded, fallbackIso),
      referenceUrl: toSafeHttpsUrl(
        `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(cveId)}`,
      ),
    });
  }

  return items;
}

const nvdCveItemSchema = z
  .object({
    cve: z
      .object({
        id: z.string().min(1),
        published: z.string().optional(),
        descriptions: z
          .array(
            z
              .object({
                lang: z.string().optional(),
                value: z.string().optional(),
              })
              .loose(),
          )
          .optional(),
        metrics: z.record(z.string(), z.unknown()).optional(),
        references: z
          .array(
            z
              .object({
                url: z.string().optional(),
              })
              .loose(),
          )
          .optional(),
      })
      .loose(),
  })
  .loose();

function extractNvdMetrics(metrics: Record<string, unknown> | undefined): {
  score: number | null;
  severity: string | null;
} {
  if (!metrics) return { score: null, severity: null };
  for (const key of [
    "cvssMetricV40",
    "cvssMetricV31",
    "cvssMetricV30",
    "cvssMetricV2",
  ]) {
    const arr = metrics[key];
    if (!Array.isArray(arr) || arr.length === 0) continue;
    const first = arr[0];
    if (!first || typeof first !== "object") continue;
    const cvssData = (first as { cvssData?: unknown }).cvssData;
    if (cvssData && typeof cvssData === "object") {
      const rawScore = (cvssData as { baseScore?: unknown }).baseScore;
      const rawSev =
        (cvssData as { baseSeverity?: unknown }).baseSeverity ??
        (first as { baseSeverity?: unknown }).baseSeverity;
      const score =
        typeof rawScore === "number" && Number.isFinite(rawScore)
          ? rawScore
          : null;
      const severity =
        typeof rawSev === "string" && rawSev.trim() ? rawSev.trim() : null;
      if (score !== null || severity !== null) {
        return { score, severity };
      }
    }
  }
  return { score: null, severity: null };
}

function parseNvdCves(
  payload: unknown,
  fallbackIso: string,
): SecurityAdvisory[] {
  const root =
    payload && typeof payload === "object"
      ? (payload as Record<string, unknown>)
      : {};
  const rawVulns = Array.isArray(root.vulnerabilities)
    ? root.vulnerabilities
    : [];

  const items: SecurityAdvisory[] = [];
  for (const rawItem of rawVulns.slice(0, 25)) {
    const parsed = nvdCveItemSchema.safeParse(rawItem);
    if (!parsed.success) continue;
    const cve = parsed.data.cve;
    const cveId = cve.id.trim();

    const enDesc =
      cve.descriptions?.find((d) => d.lang === "en")?.value?.trim() ||
      cve.descriptions?.[0]?.value?.trim() ||
      "National Vulnerability Database CVE advisory.";

    const { score, severity } = extractNvdMetrics(cve.metrics);
    const firstRef =
      (cve.references ?? [])
        .map((r) => toSafeHttpsUrl(r.url))
        .find((r): r is string => r !== null) ??
      toSafeHttpsUrl(
        `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(cveId)}`,
      );

    items.push({
      id: cveId,
      source: "nvd-cve",
      title: `${cveId} — ${enDesc.slice(0, 88)}${enDesc.length > 88 ? "..." : ""}`,
      summary: enDesc,
      severity: mapCvssOrPriorityToSeverity(score, severity),
      cvssScore: score,
      isActivelyExploited: false,
      affectedProducts: ["NVD Tracked CVE"],
      publishedAt: normalizeIsoDate(cve.published, fallbackIso),
      referenceUrl: firstRef,
    });
  }

  return items;
}

interface SourceFetchOutcome {
  status: AdvisorySourceStatus;
  items: SecurityAdvisory[];
  kevIds?: string[];
}

async function fetchSourceSafely(
  source: AdvisorySource,
  label: string,
  url: string,
  parser: (payload: unknown, fallbackIso: string) => SecurityAdvisory[],
  checkedAt: string,
): Promise<SourceFetchOutcome> {
  try {
    const payload = await fetchAllowlistedJson(url);
    const items = parser(payload, checkedAt);
    const kevIds =
      source === "cisa-kev" ? extractCisaKevIds(payload) : undefined;
    sourceFallbackCache.set(source, {
      items,
      kevIds,
      capturedAt: checkedAt,
    });
    return {
      status: {
        source,
        label,
        ok: true,
        count: items.length,
        checkedAt,
      },
      items,
      kevIds,
    };
  } catch (err) {
    const errMsg =
      err instanceof Error
        ? err.message
        : "Upstream advisory feed unavailable or timed out.";
    log.warn({ source, url, err: errMsg }, "Security advisory feed degraded");

    const cached = sourceFallbackCache.get(source);
    const fallbackItems = cached ? cached.items : [];
    return {
      status: {
        source,
        label,
        ok: false,
        count: fallbackItems.length,
        error: cached
          ? `Upstream unavailable (${errMsg}); showing cached snapshot.`
          : "Upstream feed unavailable or timed out.",
        checkedAt,
      },
      items: fallbackItems,
      kevIds: cached?.kevIds,
    };
  }
}

export async function getSecurityAdvisories(): Promise<SecurityAdvisoriesResult> {
  "use cache";
  cacheTag(CACHE_TAGS.securityAdvisories);
  cacheTag(CACHE_TAGS.securityAdvisoriesUbuntu);
  cacheTag(CACHE_TAGS.securityAdvisoriesCve);

  const fetchedAt = new Date().toISOString();
  const nvdUrl = buildNvdCveUrl(Date.parse(fetchedAt));

  const settled = await Promise.allSettled([
    fetchSourceSafely(
      "ubuntu-usn",
      "Ubuntu Security Notices (USN)",
      UBUNTU_USN_URL,
      parseUbuntuNotices,
      fetchedAt,
    ),
    fetchSourceSafely(
      "cisa-kev",
      "CISA Known Exploited (KEV)",
      CISA_KEV_URL,
      parseCisaKev,
      fetchedAt,
    ),
    fetchSourceSafely(
      "nvd-cve",
      "NIST NVD CVE Feed",
      nvdUrl,
      parseNvdCves,
      fetchedAt,
    ),
  ]);

  const sources: AdvisorySourceStatus[] = [];
  const allItems: SecurityAdvisory[] = [];
  const kevIds = new Set<string>();

  const fallbackMeta: { source: AdvisorySource; label: string }[] = [
    { source: "ubuntu-usn", label: "Ubuntu Security Notices (USN)" },
    { source: "cisa-kev", label: "CISA Known Exploited (KEV)" },
    { source: "nvd-cve", label: "NIST NVD CVE Feed" },
  ];

  settled.forEach((res, idx) => {
    if (res.status === "fulfilled") {
      sources.push(res.value.status);
      allItems.push(...res.value.items);
      for (const cveId of res.value.kevIds ?? []) {
        kevIds.add(cveId.toUpperCase());
      }
    } else {
      const meta = fallbackMeta[idx];
      sources.push({
        source: meta.source,
        label: meta.label,
        ok: false,
        count: 0,
        error: "Upstream feed unavailable.",
        checkedAt: fetchedAt,
      });
    }
  });

  if (sources.some((s) => !s.ok)) {
    cacheLife({
      stale: 30,
      revalidate: 60,
      expire: 120,
    });
  } else {
    cacheLife({
      stale: 300,
      revalidate: 900,
      expire: 3600,
    });
  }

  for (const item of allItems) {
    if (item.source === "cisa-kev" || item.isActivelyExploited) {
      kevIds.add(item.id.toUpperCase());
    }
  }

  const enriched = allItems.map((item) => {
    const matchesKev =
      kevIds.has(item.id.toUpperCase()) ||
      item.affectedProducts.some((p) => kevIds.has(p.toUpperCase()));
    if (matchesKev) {
      return {
        ...item,
        isActivelyExploited: true,
      };
    }
    return item;
  });

  enriched.sort((a, b) => {
    if (a.isActivelyExploited !== b.isActivelyExploited) {
      return a.isActivelyExploited ? -1 : 1;
    }
    return b.publishedAt.localeCompare(a.publishedAt);
  });

  const summary = {
    total: enriched.length,
    critical: enriched.filter((a) => a.severity === "Critical").length,
    high: enriched.filter((a) => a.severity === "High").length,
    medium: enriched.filter((a) => a.severity === "Medium").length,
    low: enriched.filter((a) => a.severity === "Low").length,
    unknown: enriched.filter((a) => a.severity === "Unknown").length,
    kevCount: enriched.filter((a) => a.isActivelyExploited).length,
    ubuntuCount: enriched.filter((a) => a.source === "ubuntu-usn").length,
    cisaCount: enriched.filter((a) => a.source === "cisa-kev").length,
    nvdCount: enriched.filter((a) => a.source === "nvd-cve").length,
  };

  return {
    advisories: enriched,
    sources,
    summary,
    fetchedAt,
  };
}

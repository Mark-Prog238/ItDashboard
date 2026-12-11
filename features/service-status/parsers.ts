import { z } from "zod";
import { sanitizeExternalHttpsUrl } from "./registry";
import type {
  ServiceFeedDefinition,
  ServiceHealthLevel,
  ServiceIncident,
  ServiceStatusItem,
} from "./types";

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : " ";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : " ";
    });
}

export function stripHtmlToText(raw: unknown, maxLen = 280): string {
  if (typeof raw !== "string") return "";
  const decoded = decodeHtmlEntities(raw);
  const withoutTags = decoded
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!Number.isFinite(maxLen) || withoutTags.length <= maxLen) {
    return withoutTags;
  }
  return `${withoutTags.slice(0, Math.max(3, maxLen) - 3)}...`;
}

function normalizeIsoTimestamp(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const d = new Date(raw.trim());
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

export interface ParsedRssItem {
  title: string;
  description: string;
  pubDate: string | null;
  link: string | null;
  status: string | null;
}

function extractXmlTagText(
  block: string,
  tagName: string,
  maxLen = 320
): string {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const openRegex = new RegExp(`<${escaped}(?=[\\s>/])[^>]*>`, "i");
  const openMatch = openRegex.exec(block);
  if (!openMatch) return "";
  const contentStart = openMatch.index + openMatch[0].length;
  const closeRegex = new RegExp(`</${escaped}\\s*>`, "i");
  const rest = block.slice(contentStart);
  const closeMatch = closeRegex.exec(rest);
  if (!closeMatch) return "";
  const inner = rest.slice(0, closeMatch.index).trim();
  const cdataRemoved = inner
    .replace(/^<!\[CDATA\[/i, "")
    .replace(/\]\]>$/i, "");
  return stripHtmlToText(cdataRemoved, maxLen);
}

function isHtmlErrorDocument(rawXml: string): boolean {
  const head = rawXml.trimStart().slice(0, 512).toLowerCase();
  return (
    head.startsWith("<!doctype html") ||
    head.startsWith("<html") ||
    (head.includes("<html") && head.includes("<body"))
  );
}

export function parseRssFeedXml(rawXml: string): {
  lastBuildDate: string | null;
  items: ParsedRssItem[];
} {
  const lastBuildRaw = extractXmlTagText(rawXml, "lastBuildDate");
  const lastBuildDate = normalizeIsoTimestamp(lastBuildRaw);
  const items: ParsedRssItem[] = [];

  let cursor = 0;
  const lower = rawXml.toLowerCase();
  while (items.length < 15) {
    const itemStart = lower.indexOf("<item", cursor);
    if (itemStart === -1) break;
    const itemEnd = lower.indexOf("</item>", itemStart);
    if (itemEnd === -1) break;
    const block = rawXml.slice(itemStart, itemEnd + 7);
    cursor = itemEnd + 7;

    const title = extractXmlTagText(block, "title");
    const description = extractXmlTagText(block, "description");
    const pubDate = normalizeIsoTimestamp(extractXmlTagText(block, "pubDate"));
    const link = sanitizeExternalHttpsUrl(
      extractXmlTagText(block, "link", Number.POSITIVE_INFINITY)
    );
    const status = extractXmlTagText(block, "status") || null;

    if (title || description) {
      items.push({ title, description, pubDate, link, status });
    }
  }

  return { lastBuildDate, items };
}

function isHealthyRssItem(item: ParsedRssItem): boolean {
  const statusLower = (item.status ?? "").toLowerCase();
  if (
    statusLower === "available" ||
    statusLower === "operational" ||
    statusLower === "healthy" ||
    statusLower === "normal"
  ) {
    return true;
  }
  const combined = `${item.title} ${item.description}`.toLowerCase();
  if (
    combined.includes("all microsoft 365") &&
    combined.includes("operational")
  ) {
    return true;
  }
  if (
    combined.includes("no active service incidents") ||
    combined.includes("no azure issues detected") ||
    combined.includes("this site is updated when service issues") ||
    combined.includes("all systems operational")
  ) {
    return true;
  }
  return false;
}

export function parseRssAsServiceStatus(
  rawXml: string,
  def: ServiceFeedDefinition,
  checkedAt: string
): ServiceStatusItem {
  if (isHtmlErrorDocument(rawXml)) {
    throw new Error("Upstream returned an HTML page instead of an RSS/XML feed.");
  }

  const parsed = parseRssFeedXml(rawXml);
  const activeIncidents: ServiceIncident[] = [];

  parsed.items.forEach((item, idx) => {
    if (!isHealthyRssItem(item)) {
      activeIncidents.push({
        id: `${def.id}-rss-${idx + 1}`,
        title: item.title || `${def.name} Service Notice`,
        status: item.status || "investigating",
        impact: "degraded",
        summary: item.description || "Active service incident reported via RSS.",
        updatedAt: item.pubDate ?? parsed.lastBuildDate ?? checkedAt,
        url: item.link ?? sanitizeExternalHttpsUrl(def.sourceUrl),
      });
    }
  });

  const health: ServiceHealthLevel =
    activeIncidents.length > 0 ? "degraded" : "operational";

  return {
    id: def.id,
    name: def.name,
    category: def.category,
    provider: def.provider,
    health,
    statusLabel:
      activeIncidents.length > 0
        ? `${activeIncidents.length} Active Incident(s)`
        : "All Systems Operational",
    activeIncidentsCount: activeIncidents.length,
    incidents: activeIncidents,
    lastCheckedAt: checkedAt,
    lastUpdatedAt: parsed.lastBuildDate ?? checkedAt,
    sourceUrl: sanitizeExternalHttpsUrl(def.sourceUrl) ?? def.sourceUrl,
  };
}

const statuspageV2Schema = z
  .object({
    page: z
      .object({
        updated_at: z.string().optional(),
      })
      .loose()
      .optional(),
    status: z
      .object({
        indicator: z.string().optional(),
        description: z.string().optional(),
      })
      .loose()
      .optional(),
    incidents: z
      .array(
        z
          .object({
            id: z.string().optional(),
            name: z.string().optional(),
            status: z.string().optional(),
            impact: z.string().optional(),
            shortlink: z.string().optional(),
            updated_at: z.string().optional(),
            created_at: z.string().optional(),
            incident_updates: z
              .array(
                z
                  .object({
                    body: z.string().optional(),
                  })
                  .loose()
              )
              .optional(),
          })
          .loose()
      )
      .optional(),
  })
  .loose();

function mapStatuspageIndicator(indicator: string | undefined): ServiceHealthLevel {
  const norm = (indicator ?? "").trim().toLowerCase();
  if (norm === "none") return "operational";
  if (norm === "minor") return "degraded";
  if (norm === "major" || norm === "critical") return "outage";
  if (norm === "maintenance") return "maintenance";
  return "unknown";
}

export function parseStatuspageV2Summary(
  rawText: string,
  def: ServiceFeedDefinition,
  checkedAt: string
): ServiceStatusItem {
  const trimmed = rawText.trim();
  if (trimmed.startsWith("<")) {
    return parseRssAsServiceStatus(trimmed, def, checkedAt);
  }

  const parsedJson = JSON.parse(trimmed) as unknown;
  const parsed = statuspageV2Schema.parse(parsedJson);

  const rawIncidents = parsed.incidents ?? [];
  const activeIncidents: ServiceIncident[] = [];

  for (const inc of rawIncidents) {
    const st = (inc.status ?? "").toLowerCase();
    if (st === "resolved" || st === "postmortem" || st === "completed") {
      continue;
    }
    const bodyText = stripHtmlToText(inc.incident_updates?.[0]?.body ?? "");
    activeIncidents.push({
      id: inc.id ?? `${def.id}-inc-${activeIncidents.length + 1}`,
      title: stripHtmlToText(inc.name ?? `${def.name} Incident`),
      status: inc.status ?? "investigating",
      impact: inc.impact ?? "minor",
      summary: bodyText || stripHtmlToText(inc.name ?? "Active incident under investigation."),
      updatedAt:
        normalizeIsoTimestamp(inc.updated_at ?? inc.created_at) ?? checkedAt,
      url:
        sanitizeExternalHttpsUrl(inc.shortlink) ??
        sanitizeExternalHttpsUrl(def.sourceUrl),
    });
  }

  let health = mapStatuspageIndicator(parsed.status?.indicator);
  if (activeIncidents.length > 0 && health === "operational") {
    health = "degraded";
  }

  const statusLabel =
    parsed.status?.description?.trim() ||
    (health === "operational" ? "All Systems Operational" : "Service Degraded");

  return {
    id: def.id,
    name: def.name,
    category: def.category,
    provider: def.provider,
    health,
    statusLabel,
    activeIncidentsCount: activeIncidents.length,
    incidents: activeIncidents,
    lastCheckedAt: checkedAt,
    lastUpdatedAt:
      normalizeIsoTimestamp(parsed.page?.updated_at) ?? checkedAt,
    sourceUrl: sanitizeExternalHttpsUrl(def.sourceUrl) ?? def.sourceUrl,
  };
}

const microsoftPostSchema = z
  .object({
    Id: z.union([z.string(), z.number(), z.null()]).optional(),
    LastUpdatedTime: z.string().nullable().optional(),
    Title: z.string().nullable().optional(),
    Message: z.string().nullable().optional(),
    Status: z.string().nullable().optional(),
  })
  .loose();

export function parseMicrosoftPostJson(
  rawText: string,
  def: ServiceFeedDefinition,
  checkedAt: string
): ServiceStatusItem {
  const trimmed = rawText.trim();
  if (trimmed.startsWith("<")) {
    return parseRssAsServiceStatus(trimmed, def, checkedAt);
  }

  const parsedJson = JSON.parse(trimmed) as unknown;
  if (
    parsedJson &&
    typeof parsedJson === "object" &&
    "status" in parsedJson &&
    !("Status" in parsedJson)
  ) {
    return parseStatuspageV2Summary(trimmed, def, checkedAt);
  }

  const parsed = microsoftPostSchema.parse(parsedJson);
  const rawStatus = (parsed.Status ?? "Available").trim();
  const statusLower = rawStatus.toLowerCase();

  const isHealthy =
    statusLower === "available" ||
    statusLower === "operational" ||
    statusLower === "healthy" ||
    statusLower === "normal" ||
    statusLower === "";

  const incidents: ServiceIncident[] = [];
  if (!isHealthy) {
    const cleanMsg = stripHtmlToText(parsed.Message ?? "");
    const cleanTitle =
      stripHtmlToText(parsed.Title ?? "") || `${def.name} Service Advisory`;
    incidents.push({
      id: parsed.Id ? String(parsed.Id) : `${def.id}-post`,
      title: cleanTitle,
      status: rawStatus,
      impact: statusLower.includes("outage") ? "major" : "minor",
      summary: cleanMsg || cleanTitle,
      updatedAt:
        normalizeIsoTimestamp(parsed.LastUpdatedTime) ?? checkedAt,
      url: sanitizeExternalHttpsUrl(def.sourceUrl),
    });
  }

  const health: ServiceHealthLevel = isHealthy
    ? "operational"
    : statusLower.includes("outage") || statusLower.includes("unavailable")
    ? "outage"
    : "degraded";

  return {
    id: def.id,
    name: def.name,
    category: def.category,
    provider: def.provider,
    health,
    statusLabel: isHealthy ? "All Systems Operational" : rawStatus,
    activeIncidentsCount: incidents.length,
    incidents,
    lastCheckedAt: checkedAt,
    lastUpdatedAt:
      normalizeIsoTimestamp(parsed.LastUpdatedTime) ?? checkedAt,
    sourceUrl: sanitizeExternalHttpsUrl(def.sourceUrl) ?? def.sourceUrl,
  };
}

const microsoftWorkloadItemSchema = z
  .object({
    ServiceDisplayName: z.string().optional(),
    ServiceWorkloadName: z.string().optional(),
    LastUpdatedTime: z.string().nullable().optional(),
    Title: z.string().nullable().optional(),
    Message: z.string().nullable().optional(),
    Status: z.string().nullable().optional(),
  })
  .loose();

export function parseMicrosoftWorkloadsJson(
  rawText: string,
  def: ServiceFeedDefinition,
  checkedAt: string
): ServiceStatusItem {
  const trimmed = rawText.trim();
  if (trimmed.startsWith("<")) {
    return parseRssAsServiceStatus(trimmed, def, checkedAt);
  }

  const parsedJson = JSON.parse(trimmed) as unknown;
  if (!Array.isArray(parsedJson)) {
    return parseMicrosoftPostJson(trimmed, def, checkedAt);
  }

  const incidents: ServiceIncident[] = [];
  let latestUpdated: string | null = null;

  for (let idx = 0; idx < parsedJson.length; idx += 1) {
    const rawItem = parsedJson[idx];
    const parsed = microsoftWorkloadItemSchema.safeParse(rawItem);
    if (!parsed.success) continue;
    const item = parsed.data;
    const st = (item.Status ?? "Operational").trim();
    const stLower = st.toLowerCase();
    const updatedIso = normalizeIsoTimestamp(item.LastUpdatedTime);
    if (updatedIso && (!latestUpdated || updatedIso > latestUpdated)) {
      latestUpdated = updatedIso;
    }

    const isHealthy =
      stLower === "operational" ||
      stLower === "available" ||
      stLower === "healthy" ||
      stLower === "normal";

    if (!isHealthy) {
      const workloadName =
        item.ServiceDisplayName?.trim() ||
        item.ServiceWorkloadName?.trim() ||
        def.name;
      incidents.push({
        id: `${def.id}-${workloadName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${idx}`,
        title:
          stripHtmlToText(item.Title ?? "") || `${workloadName}: ${st}`,
        status: st,
        impact: "degraded",
        summary:
          stripHtmlToText(item.Message ?? "") ||
          `${workloadName} reported non-operational status (${st}).`,
        updatedAt: updatedIso ?? checkedAt,
        url: sanitizeExternalHttpsUrl(def.sourceUrl),
      });
    }
  }

  const health: ServiceHealthLevel =
    incidents.length === 0 ? "operational" : "degraded";

  return {
    id: def.id,
    name: def.name,
    category: def.category,
    provider: def.provider,
    health,
    statusLabel:
      incidents.length === 0
        ? "All Workloads Operational"
        : `${incidents.length} Workload(s) Affected`,
    activeIncidentsCount: incidents.length,
    incidents,
    lastCheckedAt: checkedAt,
    lastUpdatedAt: latestUpdated ?? checkedAt,
    sourceUrl: sanitizeExternalHttpsUrl(def.sourceUrl) ?? def.sourceUrl,
  };
}

const azureDevOpsHealthSchema = z
  .object({
    lastUpdated: z.string().optional(),
    status: z
      .object({
        health: z.string().optional(),
        message: z.string().optional(),
      })
      .loose()
      .optional(),
  })
  .loose();

export function parseAzureDevOpsHealthJson(
  rawText: string,
  def: ServiceFeedDefinition,
  checkedAt: string
): ServiceStatusItem {
  const trimmed = rawText.trim();
  if (trimmed.startsWith("<")) {
    return parseRssAsServiceStatus(trimmed, def, checkedAt);
  }

  const parsedJson = JSON.parse(trimmed) as unknown;
  if (
    parsedJson &&
    typeof parsedJson === "object" &&
    "page" in parsedJson &&
    "status" in parsedJson
  ) {
    return parseStatuspageV2Summary(trimmed, def, checkedAt);
  }

  const parsed = azureDevOpsHealthSchema.parse(parsedJson);
  const rawHealth = (parsed.status?.health ?? "").trim().toLowerCase();
  const msg =
    stripHtmlToText(parsed.status?.message ?? "") ||
    "Everything is looking good";

  let health: ServiceHealthLevel = "unknown";
  if (
    rawHealth === "healthy" ||
    rawHealth === "operational" ||
    rawHealth === "available" ||
    rawHealth === "normal"
  ) {
    health = "operational";
  } else if (
    rawHealth === "unhealthy" ||
    rawHealth === "outage" ||
    rawHealth === "critical"
  ) {
    health = "outage";
  } else if (
    rawHealth === "degraded" ||
    rawHealth === "advisory" ||
    rawHealth === "warning"
  ) {
    health = "degraded";
  }

  const incidents: ServiceIncident[] = [];
  if (health !== "operational") {
    incidents.push({
      id: `${def.id}-health`,
      title: `Azure DevOps Status: ${rawHealth}`,
      status: rawHealth,
      impact: health,
      summary: msg,
      updatedAt: normalizeIsoTimestamp(parsed.lastUpdated) ?? checkedAt,
      url: sanitizeExternalHttpsUrl(def.sourceUrl),
    });
  }

  return {
    id: def.id,
    name: def.name,
    category: def.category,
    provider: def.provider,
    health,
    statusLabel: health === "operational" ? "All Systems Operational" : msg,
    activeIncidentsCount: incidents.length,
    incidents,
    lastCheckedAt: checkedAt,
    lastUpdatedAt: normalizeIsoTimestamp(parsed.lastUpdated) ?? checkedAt,
    sourceUrl: sanitizeExternalHttpsUrl(def.sourceUrl) ?? def.sourceUrl,
  };
}

const gcpIncidentItemSchema = z
  .object({
    id: z.string().optional(),
    begin: z.string().optional(),
    end: z.string().nullable().optional(),
    modified: z.string().optional(),
    external_desc: z.string().optional(),
    severity: z.string().optional(),
    service_name: z.string().optional(),
    uri: z.string().optional(),
    most_recent_update: z
      .object({
        status: z.string().optional(),
        text: z.string().optional(),
        modified: z.string().optional(),
      })
      .loose()
      .optional(),
  })
  .loose();

export function parseGoogleCloudIncidentsJson(
  rawText: string,
  def: ServiceFeedDefinition,
  checkedAt: string
): ServiceStatusItem {
  const trimmed = rawText.trim();
  if (trimmed.startsWith("<")) {
    return parseRssAsServiceStatus(trimmed, def, checkedAt);
  }

  const parsedJson = JSON.parse(trimmed) as unknown;
  const rawList = Array.isArray(parsedJson) ? parsedJson : [];

  const activeIncidents: ServiceIncident[] = [];
  let latestModified: string | null = null;

  for (const rawItem of rawList) {
    const parsed = gcpIncidentItemSchema.safeParse(rawItem);
    if (!parsed.success) continue;
    const item = parsed.data;
    const modIso = normalizeIsoTimestamp(
      item.modified ?? item.most_recent_update?.modified ?? item.begin
    );
    if (modIso && (!latestModified || modIso > latestModified)) {
      latestModified = modIso;
    }

    if (item.end && item.end.trim() !== "") {
      continue;
    }

    const uriPath = item.uri ? item.uri.replace(/^\/+/, "") : "";
    const fullUrl = uriPath
      ? sanitizeExternalHttpsUrl(`https://status.cloud.google.com/${uriPath}`)
      : sanitizeExternalHttpsUrl(def.sourceUrl);

    activeIncidents.push({
      id: item.id ?? `${def.id}-${activeIncidents.length + 1}`,
      title:
        stripHtmlToText(item.external_desc ?? "") ||
        `${item.service_name ?? "Google Cloud"} Incident`,
      status: item.most_recent_update?.status ?? "SERVICE_DISRUPTION",
      impact: item.severity ?? "medium",
      summary:
        stripHtmlToText(item.most_recent_update?.text ?? "") ||
        stripHtmlToText(item.external_desc ?? "Active Google Cloud incident."),
      updatedAt: modIso ?? checkedAt,
      url: fullUrl,
    });
  }

  const health: ServiceHealthLevel =
    activeIncidents.length === 0
      ? "operational"
      : activeIncidents.some(
          (i) =>
            i.status.toUpperCase().includes("OUTAGE") ||
            i.impact.toLowerCase() === "high"
        )
      ? "outage"
      : "degraded";

  return {
    id: def.id,
    name: def.name,
    category: def.category,
    provider: def.provider,
    health,
    statusLabel:
      activeIncidents.length === 0
        ? "All Systems Operational"
        : `${activeIncidents.length} Active Incident(s)`,
    activeIncidentsCount: activeIncidents.length,
    incidents: activeIncidents,
    lastCheckedAt: checkedAt,
    lastUpdatedAt: latestModified ?? checkedAt,
    sourceUrl: sanitizeExternalHttpsUrl(def.sourceUrl) ?? def.sourceUrl,
  };
}

export function parseServiceFeedPayload(
  rawText: string,
  def: ServiceFeedDefinition,
  checkedAt: string
): ServiceStatusItem {
  switch (def.parserKind) {
    case "statuspage-v2":
      return parseStatuspageV2Summary(rawText, def, checkedAt);
    case "microsoft-post":
      return parseMicrosoftPostJson(rawText, def, checkedAt);
    case "microsoft-workloads":
      return parseMicrosoftWorkloadsJson(rawText, def, checkedAt);
    case "microsoft-azure-rss":
      return parseRssAsServiceStatus(rawText, def, checkedAt);
    case "azure-devops":
      return parseAzureDevOpsHealthJson(rawText, def, checkedAt);
    case "google-cloud":
      return parseGoogleCloudIncidentsJson(rawText, def, checkedAt);
  }
}

import type { ServiceFeedDefinition } from "./types";

export const ALLOWED_STATUS_HOSTS = new Set<string>([
  "status.cloud.microsoft",
  "azure.status.microsoft",
  "rssfeed.azure.status.microsoft",
  "status.dev.azure.com",
  "www.cloudflarestatus.com",
  "www.githubstatus.com",
  "status.atlassian.com",
  "status.cloud.google.com",
]);

const MAX_STATUS_RESPONSE_BYTES = 8 * 1024 * 1024;
const STATUS_TIMEOUT_MS = 6000;
const MAX_REDIRECT_HOPS = 2;

export function validateAllowlistedHttpsUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid status endpoint URL.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("Status endpoint URL must use https://.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("Status endpoint URL must not include credentials.");
  }
  if (parsed.port && parsed.port !== "443") {
    throw new Error("Status endpoint URL must use port 443.");
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!ALLOWED_STATUS_HOSTS.has(hostname)) {
    throw new Error(`Disallowed status endpoint host: ${hostname}`);
  }
  return parsed;
}

export function sanitizeExternalHttpsUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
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

export async function fetchAllowlistedText(rawUrl: string): Promise<string> {
  let currentUrl = validateAllowlistedHttpsUrl(rawUrl);

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop += 1) {
    const response = await fetch(currentUrl.toString(), {
      method: "GET",
      headers: {
        Accept: "application/json, application/rss+xml, text/xml;q=0.9, */*;q=0.8",
        "User-Agent": "ButanPlin-IT-Dashboard/1.0",
      },
      redirect: "manual",
      signal: AbortSignal.timeout(STATUS_TIMEOUT_MS),
    });

    if (
      response.status >= 300 &&
      response.status < 400 &&
      response.headers.get("location")
    ) {
      if (hop === MAX_REDIRECT_HOPS) {
        throw new Error("Status endpoint exceeded maximum redirect hops.");
      }
      const nextLocation = response.headers.get("location") ?? "";
      const resolved = new URL(nextLocation, currentUrl).toString();
      currentUrl = validateAllowlistedHttpsUrl(resolved);
      continue;
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from ${currentUrl.hostname}`);
    }

    const contentLengthHeader = response.headers.get("content-length");
    if (contentLengthHeader) {
      const declaredBytes = Number(contentLengthHeader);
      if (
        Number.isFinite(declaredBytes) &&
        declaredBytes > MAX_STATUS_RESPONSE_BYTES
      ) {
        throw new Error("Upstream status payload exceeded 8 MB limit.");
      }
    }

    if (!response.body) {
      const text = await response.text();
      if (Buffer.byteLength(text, "utf8") > MAX_STATUS_RESPONSE_BYTES) {
        throw new Error("Upstream status payload exceeded 8 MB limit.");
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
        if (totalBytes > MAX_STATUS_RESPONSE_BYTES) {
          await reader.cancel().catch(() => {});
          throw new Error("Upstream status payload exceeded 8 MB limit.");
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

  throw new Error("Failed to resolve upstream status response.");
}

export const SERVICE_REGISTRY: readonly ServiceFeedDefinition[] = [
  {
    id: "m365-admin",
    name: "Microsoft 365 & Entra ID",
    category: "Microsoft Cloud & M365",
    provider: "Microsoft",
    feedUrl: "https://status.cloud.microsoft/api/posts/mac",
    sourceUrl: "https://status.cloud.microsoft/",
    parserKind: "microsoft-post",
  },
  {
    id: "m365-workloads",
    name: "Microsoft Teams, Exchange & Outlook",
    category: "Microsoft Cloud & M365",
    provider: "Microsoft",
    feedUrl: "https://status.cloud.microsoft/api/posts/m365Consumer",
    sourceUrl: "https://status.cloud.microsoft/",
    parserKind: "microsoft-workloads",
  },
  {
    id: "microsoft-azure",
    name: "Microsoft Azure Cloud",
    category: "Microsoft Cloud & M365",
    provider: "Microsoft",
    feedUrl: "https://azure.status.microsoft/en-us/status/feed/",
    secondaryFeedUrl: "https://status.cloud.microsoft/api/posts/azure",
    sourceUrl: "https://azure.status.microsoft/en-us/status",
    parserKind: "microsoft-azure-rss",
  },
  {
    id: "azure-devops",
    name: "Azure DevOps Services",
    category: "Microsoft Cloud & M365",
    provider: "Microsoft",
    feedUrl:
      "https://status.dev.azure.com/_apis/status/health?api-version=7.1-preview.1",
    sourceUrl: "https://status.dev.azure.com/",
    parserKind: "azure-devops",
  },
  {
    id: "cloudflare",
    name: "Cloudflare Edge & DNS",
    category: "Network & Edge",
    provider: "Cloudflare",
    feedUrl: "https://www.cloudflarestatus.com/api/v2/summary.json",
    sourceUrl: "https://www.cloudflarestatus.com/",
    parserKind: "statuspage-v2",
  },
  {
    id: "github",
    name: "GitHub Actions & Git",
    category: "Developer & DevOps",
    provider: "GitHub",
    feedUrl: "https://www.githubstatus.com/api/v2/summary.json",
    sourceUrl: "https://www.githubstatus.com/",
    parserKind: "statuspage-v2",
  },
  {
    id: "atlassian",
    name: "Atlassian Jira & Confluence",
    category: "Developer & DevOps",
    provider: "Atlassian",
    feedUrl: "https://status.atlassian.com/api/v2/summary.json",
    sourceUrl: "https://status.atlassian.com/",
    parserKind: "statuspage-v2",
  },
  {
    id: "google-cloud",
    name: "Google Cloud Platform",
    category: "Cloud Infrastructure",
    provider: "Google Cloud",
    feedUrl: "https://status.cloud.google.com/incidents.json",
    sourceUrl: "https://status.cloud.google.com/",
    parserKind: "google-cloud",
  },
] as const;

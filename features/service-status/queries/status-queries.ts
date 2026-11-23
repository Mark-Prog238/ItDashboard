import { cacheLife, cacheTag } from "next/cache";
import {
  BoundedTtlCache,
  CACHE_TAGS,
  registerBoundedCache,
} from "@/lib/cache-tags";
import { createChildLogger } from "@/lib/logger";
import { parseServiceFeedPayload } from "../parsers";
import { fetchAllowlistedText, SERVICE_REGISTRY } from "../registry";
import type {
  ServiceFeedDefinition,
  ServiceHealthLevel,
  ServiceStatusItem,
  ServicesStatusResult,
} from "../types";

const log = createChildLogger("service-status");

const statusFallbackCache = registerBoundedCache(
  new BoundedTtlCache<string, ServiceStatusItem>({
    maxEntries: 20,
    ttlMs: 30 * 60 * 1000,
  })
);

async function checkSingleService(
  def: ServiceFeedDefinition,
  checkedAt: string
): Promise<ServiceStatusItem> {
  try {
    const rawText = await fetchAllowlistedText(def.feedUrl);
    const item = parseServiceFeedPayload(rawText, def, checkedAt);
    statusFallbackCache.set(def.id, item);
    return item;
  } catch (err) {
    const errMsg =
      err instanceof Error
        ? err.message
        : "Upstream status endpoint unavailable";
    log.warn(
      { serviceId: def.id, feedUrl: def.feedUrl, err: errMsg },
      "Upstream service status check failed"
    );

    const cached = statusFallbackCache.get(def.id);
    if (cached) {
      return {
        ...cached,
        lastCheckedAt: checkedAt,
        error: `Live check failed (${errMsg}); displaying last cached snapshot.`,
      };
    }

    return {
      id: def.id,
      name: def.name,
      category: def.category,
      provider: def.provider,
      health: "unknown",
      statusLabel: "Degraded / Upstream Unreachable",
      activeIncidentsCount: 0,
      incidents: [],
      lastCheckedAt: checkedAt,
      lastUpdatedAt: null,
      sourceUrl: def.sourceUrl,
      error: "Upstream status feed unavailable or timed out.",
    };
  }
}

function computeOverallHealth(counts: {
  operational: number;
  degraded: number;
  outage: number;
  maintenance: number;
  unknown: number;
}): ServiceHealthLevel {
  if (counts.outage > 0) return "outage";
  if (counts.degraded > 0) return "degraded";
  if (counts.maintenance > 0) return "maintenance";
  if (counts.unknown > 0) {
    return counts.operational > 0 ? "degraded" : "unknown";
  }
  return "operational";
}

export async function getServicesStatus(): Promise<ServicesStatusResult> {
  "use cache";
  cacheTag(CACHE_TAGS.serviceStatus);
  cacheLife({
    stale: 60,
    revalidate: 120,
    expire: 600,
  });

  const fetchedAt = new Date().toISOString();

  const settled = await Promise.allSettled(
    SERVICE_REGISTRY.map((def) => checkSingleService(def, fetchedAt))
  );

  const services: ServiceStatusItem[] = settled.map((res, idx) => {
    if (res.status === "fulfilled") {
      return res.value;
    }
    const def = SERVICE_REGISTRY[idx];
    return {
      id: def.id,
      name: def.name,
      category: def.category,
      provider: def.provider,
      health: "unknown",
      statusLabel: "Degraded / Upstream Unreachable",
      activeIncidentsCount: 0,
      incidents: [],
      lastCheckedAt: fetchedAt,
      lastUpdatedAt: null,
      sourceUrl: def.sourceUrl,
      error: "Upstream status feed unavailable.",
    };
  });

  const operational = services.filter((s) => s.health === "operational").length;
  const degraded = services.filter((s) => s.health === "degraded").length;
  const outage = services.filter((s) => s.health === "outage").length;
  const maintenance = services.filter((s) => s.health === "maintenance").length;
  const unknown = services.filter((s) => s.health === "unknown").length;
  const activeIncidents = services.reduce(
    (sum, s) => sum + s.activeIncidentsCount,
    0
  );

  return {
    services,
    summary: {
      total: services.length,
      operational,
      degraded,
      outage,
      maintenance,
      unknown,
      activeIncidents,
      overallHealth: computeOverallHealth({
        operational,
        degraded,
        outage,
        maintenance,
        unknown,
      }),
    },
    fetchedAt,
  };
}

/**
 * Central registry of every Next.js cache tag used by the dashboard.
 *
 * Every `"use cache"` read MUST tag itself with one of these, and every
 * mutation MUST invalidate the exact tags it affects. Keeping them in one
 * place means the admin "Cache Cleanup" control can flush everything safely.
 */
export const CACHE_TAGS = {
  posDevices: "pos-devices-data",
  posDevicesCount: "pos-devices-allDevicesCount",
  posDevicesOnline: "pos-devices-onlineDevicesCount",
  posUsers: "pos-users-data",
  posUsersCount: "pos-users-allUsersCount",
  securityAdvisories: "security-advisories",
  securityAdvisoriesUbuntu: "security-advisories-ubuntu",
  securityAdvisoriesCve: "security-advisories-cve",
  serviceStatus: "services-status",
  hypervHosts: "hyperv-hosts",
  hypervVms: "hyperv-vms",
  hypervInventory: "hyperv-inventory",
  auditStats: "audit-stats",
} as const;

export type CacheTag = (typeof CACHE_TAGS)[keyof typeof CACHE_TAGS];

export const ALL_CACHE_TAGS: readonly CacheTag[] = Object.values(CACHE_TAGS);

export const CACHE_TAG_LABELS: Record<CacheTag, string> = {
  [CACHE_TAGS.posDevices]: "POS units data",
  [CACHE_TAGS.posDevicesCount]: "POS units total count",
  [CACHE_TAGS.posDevicesOnline]: "POS units online count",
  [CACHE_TAGS.posUsers]: "POS operators data",
  [CACHE_TAGS.posUsersCount]: "POS operators total count",
  [CACHE_TAGS.securityAdvisories]: "Security advisories (all)",
  [CACHE_TAGS.securityAdvisoriesUbuntu]: "Ubuntu USN security notices",
  [CACHE_TAGS.securityAdvisoriesCve]: "CISA KEV & NVD CVE advisories",
  [CACHE_TAGS.serviceStatus]: "External IT services status",
  [CACHE_TAGS.hypervHosts]: "Hyper-V host servers",
  [CACHE_TAGS.hypervVms]: "Hyper-V virtual machines",
  [CACHE_TAGS.hypervInventory]: "Hyper-V unified inventory",
  [CACHE_TAGS.auditStats]: "Audit statistics",
};

export interface CacheTagGroup {
  id: string;
  label: string;
  description: string;
  tags: readonly CacheTag[];
}

export const CACHE_TAG_GROUPS: readonly CacheTagGroup[] = [
  {
    id: "pos-devices",
    label: "POS Units",
    description: "Mobile POS terminals, online status, and counts",
    tags: [
      CACHE_TAGS.posDevices,
      CACHE_TAGS.posDevicesCount,
      CACHE_TAGS.posDevicesOnline,
    ],
  },
  {
    id: "pos-users",
    label: "POS Operators",
    description: "Mobile POS registered operators and counts",
    tags: [CACHE_TAGS.posUsers, CACHE_TAGS.posUsersCount],
  },
  {
    id: "security-advisories",
    label: "Security Advisories",
    description: "Ubuntu USN, CISA KEV, and NVD CVE threat feeds",
    tags: [
      CACHE_TAGS.securityAdvisories,
      CACHE_TAGS.securityAdvisoriesUbuntu,
      CACHE_TAGS.securityAdvisoriesCve,
    ],
  },
  {
    id: "service-status",
    label: "Services Status",
    description: "Microsoft 365, Azure, Cloudflare, GitHub, and Cloud status",
    tags: [CACHE_TAGS.serviceStatus],
  },
  {
    id: "hyperv",
    label: "Hyper-V Inventory",
    description: "Hyper-V hosts, virtual machines, and resource allocation",
    tags: [
      CACHE_TAGS.hypervHosts,
      CACHE_TAGS.hypervVms,
      CACHE_TAGS.hypervInventory,
    ],
  },
  {
    id: "audit",
    label: "Audit Statistics",
    description: "Aggregated admin audit metrics and charts",
    tags: [CACHE_TAGS.auditStats],
  },
];

export function isCacheTag(value: unknown): value is CacheTag {
  return (
    typeof value === "string" &&
    (ALL_CACHE_TAGS as readonly string[]).includes(value)
  );
}

/**
 * Bounded in-memory TTL cache with maxEntries eviction to prevent memory leaks
 * in long-running standalone Docker containers.
 */
export const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;
export const MAX_CACHE_ENTRIES = 100;

export class BoundedTtlCache<K, V> {
  private readonly store = new Map<K, { value: V; expiresAt: number }>();
  private readonly maxEntries: number;
  private readonly ttlMs: number;

  constructor(options?: { maxEntries?: number; ttlMs?: number }) {
    this.maxEntries = Math.max(1, options?.maxEntries ?? MAX_CACHE_ENTRIES);
    this.ttlMs = Math.max(1000, options?.ttlMs ?? DEFAULT_CACHE_TTL_MS);
  }

  get(key: K): V | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() >= entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: K, value: V, customTtlMs?: number): void {
    this.pruneExpired();
    if (this.store.size >= this.maxEntries && !this.store.has(key)) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    const ttl = Math.max(1000, customTtlMs ?? this.ttlMs);
    this.store.set(key, { value, expiresAt: Date.now() + ttl });
  }

  delete(key: K): boolean {
    return this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }

  size(): number {
    this.pruneExpired();
    return this.store.size;
  }

  pruneExpired(): number {
    const now = Date.now();
    let removed = 0;
    for (const [k, v] of this.store.entries()) {
      if (now >= v.expiresAt) {
        this.store.delete(k);
        removed += 1;
      }
    }
    return removed;
  }
}

const registeredMemoryCaches = new Set<BoundedTtlCache<unknown, unknown>>();

export function registerBoundedCache<K, V>(
  cache: BoundedTtlCache<K, V>
): BoundedTtlCache<K, V> {
  registeredMemoryCaches.add(cache as BoundedTtlCache<unknown, unknown>);
  return cache;
}

export function clearInMemoryCaches(): number {
  let cleared = 0;
  for (const cache of registeredMemoryCaches) {
    cleared += cache.size();
    cache.clear();
  }
  return cleared;
}

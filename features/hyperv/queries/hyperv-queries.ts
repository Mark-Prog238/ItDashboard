import { cacheLife, cacheTag } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { dashboardDB } from "@/lib/db/pg-pool";
import { ensureHypervTables } from "../db/hyperv-schema";
import {
  HYPERV_HOST_STATUSES,
  HYPERV_VM_STATUSES,
  type HypervHost,
  type HypervHostStatus,
  type HypervInventoryData,
  type HypervInventorySummary,
  type HypervVm,
  type HypervVmStatus,
} from "../types";

function toIsoString(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === "string" && val.trim()) {
    const d = new Date(val);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
    return val;
  }
  return new Date().toISOString();
}

function toNullableNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function normalizeHostStatus(raw: unknown): HypervHostStatus {
  const s = typeof raw === "string" ? raw.toLowerCase() : "online";
  if ((HYPERV_HOST_STATUSES as readonly string[]).includes(s)) {
    return s as HypervHostStatus;
  }
  return "online";
}

function normalizeVmStatus(raw: unknown): HypervVmStatus {
  const s = typeof raw === "string" ? raw.toLowerCase() : "running";
  if ((HYPERV_VM_STATUSES as readonly string[]).includes(s)) {
    return s as HypervVmStatus;
  }
  return "running";
}

export function mapHostRow(row: Record<string, unknown>): HypervHost {
  return {
    id: Number(row.id),
    hostname: String(row.hostname ?? ""),
    ip_address:
      typeof row.ip_address === "string" && row.ip_address.trim()
        ? row.ip_address.trim()
        : null,
    cluster_name:
      typeof row.cluster_name === "string" && row.cluster_name.trim()
        ? row.cluster_name.trim()
        : null,
    location:
      typeof row.location === "string" && row.location.trim()
        ? row.location.trim()
        : null,
    os_version:
      typeof row.os_version === "string" && row.os_version.trim()
        ? row.os_version.trim()
        : null,
    role:
      typeof row.role === "string" && row.role.trim() ? row.role.trim() : null,
    cpu_cores: toNullableNumber(row.cpu_cores),
    ram_gb: toNullableNumber(row.ram_gb),
    storage_tb: toNullableNumber(row.storage_tb),
    status: normalizeHostStatus(row.status),
    notes:
      typeof row.notes === "string" && row.notes.trim()
        ? row.notes.trim()
        : null,
    created_by:
      typeof row.created_by === "string" ? row.created_by : null,
    updated_by:
      typeof row.updated_by === "string" ? row.updated_by : null,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
}

export function mapVmRow(row: Record<string, unknown>): HypervVm {
  const genNum = toNullableNumber(row.generation);
  return {
    id: Number(row.id),
    host_id: Number(row.host_id),
    host_hostname: String(row.host_hostname ?? `Host #${String(row.host_id)}`),
    host_ip_address:
      typeof row.host_ip_address === "string" && row.host_ip_address.trim()
        ? row.host_ip_address.trim()
        : null,
    host_status: normalizeHostStatus(row.host_status),
    host_location:
      typeof row.host_location === "string" && row.host_location.trim()
        ? row.host_location.trim()
        : null,
    host_cluster_name:
      typeof row.host_cluster_name === "string" && row.host_cluster_name.trim()
        ? row.host_cluster_name.trim()
        : null,
    vm_name: String(row.vm_name ?? ""),
    ip_address:
      typeof row.ip_address === "string" && row.ip_address.trim()
        ? row.ip_address.trim()
        : null,
    os: typeof row.os === "string" && row.os.trim() ? row.os.trim() : null,
    role:
      typeof row.role === "string" && row.role.trim() ? row.role.trim() : null,
    status: normalizeVmStatus(row.status),
    vcpu: Math.max(1, Number(row.vcpu) || 1),
    ram_gb: Math.max(0.25, Number(row.ram_gb) || 1),
    disk_gb: toNullableNumber(row.disk_gb),
    generation: genNum === 1 || genNum === 2 ? genNum : null,
    notes:
      typeof row.notes === "string" && row.notes.trim()
        ? row.notes.trim()
        : null,
    created_by:
      typeof row.created_by === "string" ? row.created_by : null,
    updated_by:
      typeof row.updated_by === "string" ? row.updated_by : null,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
}

export function computeHypervSummary(
  hosts: readonly HypervHost[],
  vms: readonly HypervVm[]
): HypervInventorySummary {
  return {
    totalHosts: hosts.length,
    onlineHosts: hosts.filter((h) => h.status === "online").length,
    offlineHosts: hosts.filter((h) => h.status === "offline").length,
    maintenanceHosts: hosts.filter((h) => h.status === "maintenance").length,
    decommissionedHosts: hosts.filter((h) => h.status === "decommissioned")
      .length,
    totalVms: vms.length,
    runningVms: vms.filter((v) => v.status === "running").length,
    stoppedVms: vms.filter((v) => v.status === "stopped").length,
    pausedVms: vms.filter((v) => v.status === "paused").length,
    maintenanceVms: vms.filter((v) => v.status === "maintenance").length,
    decommissionedVms: vms.filter((v) => v.status === "decommissioned").length,
    allocatedVcpu: vms.reduce((sum, v) => sum + (v.vcpu || 0), 0),
    allocatedRamGb: Number(
      vms.reduce((sum, v) => sum + (v.ram_gb || 0), 0).toFixed(2)
    ),
    allocatedDiskGb: vms.reduce((sum, v) => sum + (v.disk_gb ?? 0), 0),
    hostPhysicalCores: hosts.reduce((sum, h) => sum + (h.cpu_cores ?? 0), 0),
    hostPhysicalRamGb: hosts.reduce((sum, h) => sum + (h.ram_gb ?? 0), 0),
    hostStorageTb: Number(
      hosts.reduce((sum, h) => sum + (h.storage_tb ?? 0), 0).toFixed(2)
    ),
  };
}

export async function getHypervInventory(): Promise<HypervInventoryData> {
  "use cache";
  cacheTag(
    CACHE_TAGS.hypervInventory,
    CACHE_TAGS.hypervHosts,
    CACHE_TAGS.hypervVms
  );
  cacheLife({
    stale: 30,
    revalidate: 60,
    expire: 300,
  });

  await ensureHypervTables();

  const [hostsRes, vmsRes] = await Promise.all([
    dashboardDB.query(`
      SELECT
        id,
        hostname,
        ip_address,
        cluster_name,
        location,
        os_version,
        role,
        cpu_cores,
        ram_gb,
        storage_tb,
        status,
        notes,
        created_by,
        updated_by,
        created_at,
        updated_at
      FROM hyperv_hosts
      ORDER BY LOWER(hostname) ASC, id ASC
    `),
    dashboardDB.query(`
      SELECT
        v.id,
        v.host_id,
        h.hostname AS host_hostname,
        h.ip_address AS host_ip_address,
        h.status AS host_status,
        h.location AS host_location,
        h.cluster_name AS host_cluster_name,
        v.vm_name,
        v.ip_address,
        v.os,
        v.role,
        v.status,
        v.vcpu,
        v.ram_gb,
        v.disk_gb,
        v.generation,
        v.notes,
        v.created_by,
        v.updated_by,
        v.created_at,
        v.updated_at
      FROM hyperv_vms v
      INNER JOIN hyperv_hosts h ON h.id = v.host_id
      ORDER BY LOWER(v.vm_name) ASC, v.id ASC
    `),
  ]);

  const hosts = (hostsRes.rows as Record<string, unknown>[]).map(mapHostRow);
  const vms = (vmsRes.rows as Record<string, unknown>[]).map(mapVmRow);
  const summary = computeHypervSummary(hosts, vms);

  return {
    hosts,
    vms,
    summary,
    fetchedAt: new Date().toISOString(),
  };
}

import { CACHE_TAGS } from "@/lib/cache-tags";

export const HYPERV_CACHE_TAGS = {
  hosts: CACHE_TAGS.hypervHosts,
  vms: CACHE_TAGS.hypervVms,
  inventory: CACHE_TAGS.hypervInventory,
} as const;

export const HYPERV_HOST_STATUSES = [
  "online",
  "offline",
  "maintenance",
  "decommissioned",
] as const;

export type HypervHostStatus = (typeof HYPERV_HOST_STATUSES)[number];

export const HYPERV_VM_STATUSES = [
  "running",
  "stopped",
  "paused",
  "maintenance",
  "decommissioned",
] as const;

export type HypervVmStatus = (typeof HYPERV_VM_STATUSES)[number];

export interface HypervHost {
  id: number;
  hostname: string;
  ip_address: string | null;
  cluster_name: string | null;
  location: string | null;
  os_version: string | null;
  role: string | null;
  cpu_cores: number | null;
  ram_gb: number | null;
  storage_tb: number | null;
  status: HypervHostStatus;
  notes: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface HypervVm {
  id: number;
  host_id: number;
  host_hostname: string;
  host_ip_address: string | null;
  host_status: HypervHostStatus;
  host_location: string | null;
  host_cluster_name: string | null;
  vm_name: string;
  ip_address: string | null;
  os: string | null;
  role: string | null;
  status: HypervVmStatus;
  vcpu: number;
  ram_gb: number;
  disk_gb: number | null;
  generation: 1 | 2 | null;
  notes: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface HypervInventorySummary {
  totalHosts: number;
  onlineHosts: number;
  offlineHosts: number;
  maintenanceHosts: number;
  decommissionedHosts: number;
  totalVms: number;
  runningVms: number;
  stoppedVms: number;
  pausedVms: number;
  maintenanceVms: number;
  decommissionedVms: number;
  allocatedVcpu: number;
  allocatedRamGb: number;
  allocatedDiskGb: number;
  hostPhysicalCores: number;
  hostPhysicalRamGb: number;
  hostStorageTb: number;
}

export interface HypervInventoryData {
  hosts: HypervHost[];
  vms: HypervVm[];
  summary: HypervInventorySummary;
  fetchedAt: string;
}

export type HypervActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

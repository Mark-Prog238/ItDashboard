import { z } from "zod";
import { HYPERV_HOST_STATUSES, HYPERV_VM_STATUSES } from "./types";

const IPV4_OR_CIDR_REGEX =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}(\/(3[0-2]|[12]?\d))?$/;

const IPV6_OR_CIDR_REGEX = /^[0-9a-fA-F:]+(\/(12[0-8]|1[01]\d|[1-9]?\d))?$/;

export function isValidIpv4OrIpv6(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (IPV4_OR_CIDR_REGEX.test(trimmed)) return true;
  if (trimmed.includes(":") && IPV6_OR_CIDR_REGEX.test(trimmed)) return true;
  return false;
}

const optionalTrimmedString = (maxLen: number) =>
  z
    .string()
    .trim()
    .max(maxLen, `Must be at most ${maxLen} characters.`)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

const optionalIpAddress = z
  .string()
  .trim()
  .max(64, "IP address is too long.")
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine(
    (v) => v === null || isValidIpv4OrIpv6(v),
    "Invalid IPv4 / IPv6 address format."
  );

export const hypervHostInputSchema = z.object({
  hostname: z
    .string()
    .trim()
    .min(1, "Hostname is required.")
    .max(128, "Hostname must be at most 128 characters."),
  ip_address: optionalIpAddress,
  cluster_name: optionalTrimmedString(120),
  location: optionalTrimmedString(120),
  os_version: optionalTrimmedString(120),
  role: optionalTrimmedString(120),
  cpu_cores: z
    .number()
    .int("CPU cores must be a whole number.")
    .min(1, "CPU cores must be at least 1.")
    .max(4096, "CPU cores cannot exceed 4096.")
    .nullable()
    .optional()
    .transform((v) => (v === undefined ? null : v)),
  ram_gb: z
    .number()
    .int("Host RAM (GB) must be a whole number.")
    .min(1, "Host RAM (GB) must be at least 1.")
    .max(65536, "Host RAM (GB) cannot exceed 65536.")
    .nullable()
    .optional()
    .transform((v) => (v === undefined ? null : v)),
  storage_tb: z
    .number()
    .min(0, "Storage (TB) cannot be negative.")
    .max(10000, "Storage (TB) cannot exceed 10000.")
    .nullable()
    .optional()
    .transform((v) => (v === undefined ? null : v)),
  status: z.enum(HYPERV_HOST_STATUSES).default("online"),
  notes: optionalTrimmedString(1000),
});

export const hypervHostUpdateSchema = hypervHostInputSchema.extend({
  id: z.number().int().min(1, "Valid host ID is required."),
});

export const hypervVmInputSchema = z.object({
  host_id: z
    .number()
    .int("Host ID must be an integer.")
    .min(1, "Please select a parent Hyper-V host."),
  vm_name: z
    .string()
    .trim()
    .min(1, "Virtual machine name is required.")
    .max(128, "Virtual machine name must be at most 128 characters."),
  ip_address: optionalIpAddress,
  os: optionalTrimmedString(120),
  role: optionalTrimmedString(120),
  status: z.enum(HYPERV_VM_STATUSES).default("running"),
  vcpu: z
    .number()
    .int("vCPU count must be an integer.")
    .min(1, "vCPU count must be at least 1.")
    .max(512, "vCPU count cannot exceed 512."),
  ram_gb: z
    .number()
    .min(0.25, "RAM (GB) must be at least 0.25 GB.")
    .max(16384, "RAM (GB) cannot exceed 16384 GB."),
  disk_gb: z
    .number()
    .int("Disk (GB) must be an integer.")
    .min(1, "Disk (GB) must be at least 1 GB.")
    .max(1048576, "Disk (GB) cannot exceed 1,048,576 GB.")
    .nullable()
    .optional()
    .transform((v) => (v === undefined ? null : v)),
  generation: z
    .union([z.literal(1), z.literal(2)])
    .nullable()
    .optional()
    .transform((v) => (v === undefined ? null : v)),
  notes: optionalTrimmedString(1000),
});

export const hypervVmUpdateSchema = hypervVmInputSchema.extend({
  id: z.number().int().min(1, "Valid VM ID is required."),
});

export type HypervHostInput = z.input<typeof hypervHostInputSchema>;
export type HypervHostUpdateInput = z.input<typeof hypervHostUpdateSchema>;
export type HypervVmInput = z.input<typeof hypervVmInputSchema>;
export type HypervVmUpdateInput = z.input<typeof hypervVmUpdateSchema>;

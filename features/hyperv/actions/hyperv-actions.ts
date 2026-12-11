"use server";

import { revalidatePath, revalidateTag, updateTag } from "next/cache";
import { requireAuthorized } from "@/features/auth/functions/auth-ldap-helper";
import { logAudit } from "@/lib/audit";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { dashboardDB } from "@/lib/db/pg-pool";
import { getServerLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n/translate";
import { createChildLogger } from "@/lib/logger";
import { ensureHypervTables, mapHypervPgError } from "../db/hyperv-schema";
import { mapHostRow } from "../queries/hyperv-queries";
import type { HypervActionResult, HypervHost } from "../types";
import {
  hypervHostInputSchema,
  hypervHostUpdateSchema,
  hypervVmInputSchema,
  hypervVmUpdateSchema,
  type HypervHostInput,
  type HypervHostUpdateInput,
  type HypervVmInput,
  type HypervVmUpdateInput,
} from "../validation";

const log = createChildLogger("hyperv:actions");

function invalidateHypervCache() {
  for (const tag of [
    CACHE_TAGS.hypervInventory,
    CACHE_TAGS.hypervHosts,
    CACHE_TAGS.hypervVms,
  ]) {
    try {
      updateTag(tag);
    } catch {
      revalidateTag(tag, "max");
    }
  }
  revalidatePath("/infrastructure");
  revalidatePath("/infrastructure/hyperv");
  revalidatePath("/dashboard");
}

function computeDiff<T extends object>(
  before: T,
  after: T,
  keys: readonly (keyof T)[]
): {
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  changedFields: string[];
} {
  const beforeDiff: Record<string, unknown> = {};
  const afterDiff: Record<string, unknown> = {};
  const changedFields: string[] = [];

  for (const k of keys) {
    const prevVal = before[k] ?? null;
    const nextVal = after[k] ?? null;
    if (prevVal !== nextVal) {
      const keyStr = String(k);
      beforeDiff[keyStr] = prevVal;
      afterDiff[keyStr] = nextVal;
      changedFields.push(keyStr);
    }
  }

  return { before: beforeDiff, after: afterDiff, changedFields };
}

function extractPgErrorMeta(err: unknown) {
  const errName = err instanceof Error ? err.name : "Error";
  const errCode =
    err && typeof err === "object" && "code" in err
      ? String((err as { code?: unknown }).code ?? "")
      : undefined;
  const errMessage =
    err instanceof Error ? err.message.slice(0, 300) : String(err).slice(0, 300);
  return { errName, errCode, errMessage };
}

export async function createHypervHostAction(
  input: HypervHostInput
): Promise<HypervActionResult<HypervHost>> {
  const locale = await getServerLocale();
  const t = createTranslator(locale);
  const auth = await requireAuthorized(
    "HYPERV_CREATE",
    "hyperv_host_create",
    "hyperv_host"
  );
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const parsed = hypervHostInputSchema.safeParse(input);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? t("hyperv.server.invalidPayload");
    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "hyperv_host_create",
      resourceType: "hyperv_host",
      status: "failure",
      details: { reason: "validation_failed", errorMessage: firstIssue },
    });
    return { ok: false, error: t("hyperv.hostDialog.validationError") };
  }

  const d = parsed.data;
  try {
    await ensureHypervTables();
    const res = await dashboardDB.query(
      `
      INSERT INTO hyperv_hosts (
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
        updated_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $12)
      RETURNING *
      `,
      [
        d.hostname,
        d.ip_address,
        d.cluster_name,
        d.location,
        d.os_version,
        d.role,
        d.cpu_cores,
        d.ram_gb,
        d.storage_tb,
        d.status,
        d.notes,
        auth.session.user.email ?? auth.session.user.id,
      ]
    );

    const created = mapHostRow(res.rows[0] as Record<string, unknown>);
    invalidateHypervCache();

    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "hyperv_host_create",
      resourceType: "hyperv_host",
      resourceId: String(created.id),
      status: "success",
      details: {
        hostname: created.hostname,
        ip_address: created.ip_address,
        status: created.status,
      },
    });
    log.info(
      { hostId: created.id, hostname: created.hostname },
      "Created Hyper-V host"
    );

    return { ok: true, data: created };
  } catch (err) {
    const friendly = mapHypervPgError(err, "host", "create", locale);
    const meta = extractPgErrorMeta(err);
    log.error({ err, hostname: d.hostname }, "Failed to create Hyper-V host");
    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "hyperv_host_create",
      resourceType: "hyperv_host",
      status: "error",
      details: {
        reason: "database_error",
        hostname: d.hostname,
        error: friendly,
        errorName: meta.errName,
        errorCode: meta.errCode,
        errorMessage: meta.errMessage,
      },
    });
    return { ok: false, error: friendly };
  }
}

export async function updateHypervHostAction(
  input: HypervHostUpdateInput
): Promise<HypervActionResult<HypervHost>> {
  const locale = await getServerLocale();
  const t = createTranslator(locale);
  const auth = await requireAuthorized(
    "HYPERV_EDIT",
    "hyperv_host_update",
    "hyperv_host"
  );
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const parsed = hypervHostUpdateSchema.safeParse(input);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? t("hyperv.server.invalidPayload");
    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "hyperv_host_update",
      resourceType: "hyperv_host",
      status: "failure",
      details: { reason: "validation_failed", errorMessage: firstIssue },
    });
    return { ok: false, error: t("hyperv.hostDialog.validationError") };
  }

  const d = parsed.data;
  try {
    await ensureHypervTables();
    const existingRes = await dashboardDB.query(
      `SELECT * FROM hyperv_hosts WHERE id = $1`,
      [d.id]
    );
    if (!existingRes.rows.length) {
      return { ok: false, error: t("hyperv.server.hostNotFound") };
    }
    const before = mapHostRow(existingRes.rows[0] as Record<string, unknown>);

    const updateRes = await dashboardDB.query(
      `
      UPDATE hyperv_hosts
      SET
        hostname = $1,
        ip_address = $2,
        cluster_name = $3,
        location = $4,
        os_version = $5,
        role = $6,
        cpu_cores = $7,
        ram_gb = $8,
        storage_tb = $9,
        status = $10,
        notes = $11,
        updated_by = $12,
        updated_at = NOW()
      WHERE id = $13
      RETURNING *
      `,
      [
        d.hostname,
        d.ip_address,
        d.cluster_name,
        d.location,
        d.os_version,
        d.role,
        d.cpu_cores,
        d.ram_gb,
        d.storage_tb,
        d.status,
        d.notes,
        auth.session.user.email ?? auth.session.user.id,
        d.id,
      ]
    );

    if (!updateRes.rows.length) {
      return { ok: false, error: t("hyperv.server.hostNotFound") };
    }

    const after = mapHostRow(updateRes.rows[0] as Record<string, unknown>);
    const diff = computeDiff(before, after, [
      "hostname",
      "ip_address",
      "cluster_name",
      "location",
      "os_version",
      "role",
      "cpu_cores",
      "ram_gb",
      "storage_tb",
      "status",
      "notes",
    ]);

    invalidateHypervCache();

    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "hyperv_host_update",
      resourceType: "hyperv_host",
      resourceId: String(after.id),
      status: "success",
      details: {
        hostname: after.hostname,
        before: diff.before,
        after: diff.after,
        changedFields: diff.changedFields,
      },
    });
    log.info(
      { hostId: after.id, changedFields: diff.changedFields },
      "Updated Hyper-V host"
    );

    return { ok: true, data: after };
  } catch (err) {
    const friendly = mapHypervPgError(err, "host", "update", locale);
    const meta = extractPgErrorMeta(err);
    log.error({ err, hostId: d.id }, "Failed to update Hyper-V host");
    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "hyperv_host_update",
      resourceType: "hyperv_host",
      resourceId: String(d.id),
      status: "error",
      details: {
        reason: "database_error",
        error: friendly,
        errorName: meta.errName,
        errorCode: meta.errCode,
        errorMessage: meta.errMessage,
      },
    });
    return { ok: false, error: friendly };
  }
}

export async function deleteHypervHostAction(
  hostId: number
): Promise<HypervActionResult<{ id: number }>> {
  const locale = await getServerLocale();
  const t = createTranslator(locale);
  const auth = await requireAuthorized(
    "HYPERV_EDIT",
    "hyperv_host_delete",
    "hyperv_host"
  );
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  if (!Number.isInteger(hostId) || hostId < 1) {
    return { ok: false, error: t("hyperv.server.invalidHostId") };
  }

  try {
    await ensureHypervTables();
    const deleteRes = await dashboardDB.query(
      `DELETE FROM hyperv_hosts WHERE id = $1 RETURNING id, hostname, ip_address, status`,
      [hostId]
    );
    if (!deleteRes.rows.length) {
      return { ok: false, error: t("hyperv.server.hostNotFound") };
    }
    const existing = deleteRes.rows[0] as Record<string, unknown>;
    invalidateHypervCache();

    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "hyperv_host_delete",
      resourceType: "hyperv_host",
      resourceId: String(hostId),
      status: "success",
      details: { before: existing },
    });
    log.info({ hostId }, "Deleted Hyper-V host");

    return { ok: true, data: { id: hostId } };
  } catch (err) {
    const friendly = mapHypervPgError(err, "host", "delete", locale);
    const meta = extractPgErrorMeta(err);
    log.warn({ err, hostId }, "Failed to delete Hyper-V host");
    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "hyperv_host_delete",
      resourceType: "hyperv_host",
      resourceId: String(hostId),
      status: "failure",
      details: {
        reason: "delete_constraint_or_db_error",
        error: friendly,
        errorName: meta.errName,
        errorCode: meta.errCode,
        errorMessage: meta.errMessage,
      },
    });
    return { ok: false, error: friendly };
  }
}

export async function createHypervVmAction(
  input: HypervVmInput
): Promise<HypervActionResult<{ id: number; vm_name: string }>> {
  const locale = await getServerLocale();
  const t = createTranslator(locale);
  const auth = await requireAuthorized(
    "HYPERV_CREATE",
    "hyperv_vm_create",
    "hyperv_vm"
  );
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const parsed = hypervVmInputSchema.safeParse(input);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? t("hyperv.server.invalidPayload");
    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "hyperv_vm_create",
      resourceType: "hyperv_vm",
      status: "failure",
      details: { reason: "validation_failed", errorMessage: firstIssue },
    });
    return { ok: false, error: t("hyperv.vmDialog.validationError") };
  }

  const d = parsed.data;
  try {
    await ensureHypervTables();
    const res = await dashboardDB.query(
      `
      INSERT INTO hyperv_vms (
        host_id,
        vm_name,
        ip_address,
        os,
        role,
        status,
        vcpu,
        ram_gb,
        disk_gb,
        generation,
        notes,
        created_by,
        updated_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $12)
      RETURNING id, vm_name, host_id, ip_address, status, vcpu, ram_gb
      `,
      [
        d.host_id,
        d.vm_name,
        d.ip_address,
        d.os,
        d.role,
        d.status,
        d.vcpu,
        d.ram_gb,
        d.disk_gb,
        d.generation,
        d.notes,
        auth.session.user.email ?? auth.session.user.id,
      ]
    );

    const row = res.rows[0] as Record<string, unknown>;
    const createdId = Number(row.id);
    invalidateHypervCache();

    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "hyperv_vm_create",
      resourceType: "hyperv_vm",
      resourceId: String(createdId),
      status: "success",
      details: {
        vm_name: d.vm_name,
        host_id: d.host_id,
        ip_address: d.ip_address,
        status: d.status,
        vcpu: d.vcpu,
        ram_gb: d.ram_gb,
      },
    });
    log.info(
      { vmId: createdId, vmName: d.vm_name, hostId: d.host_id },
      "Created Hyper-V VM"
    );

    return {
      ok: true,
      data: { id: createdId, vm_name: String(row.vm_name ?? d.vm_name) },
    };
  } catch (err) {
    const friendly = mapHypervPgError(err, "vm", "create", locale);
    const meta = extractPgErrorMeta(err);
    log.error({ err, vmName: d.vm_name }, "Failed to create Hyper-V VM");
    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "hyperv_vm_create",
      resourceType: "hyperv_vm",
      status: "error",
      details: {
        reason: "database_error",
        vm_name: d.vm_name,
        error: friendly,
        errorName: meta.errName,
        errorCode: meta.errCode,
        errorMessage: meta.errMessage,
      },
    });
    return { ok: false, error: friendly };
  }
}

export async function updateHypervVmAction(
  input: HypervVmUpdateInput
): Promise<HypervActionResult<{ id: number; vm_name: string }>> {
  const locale = await getServerLocale();
  const t = createTranslator(locale);
  const auth = await requireAuthorized(
    "HYPERV_EDIT",
    "hyperv_vm_update",
    "hyperv_vm"
  );
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const parsed = hypervVmUpdateSchema.safeParse(input);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? t("hyperv.server.invalidPayload");
    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "hyperv_vm_update",
      resourceType: "hyperv_vm",
      status: "failure",
      details: { reason: "validation_failed", errorMessage: firstIssue },
    });
    return { ok: false, error: t("hyperv.vmDialog.validationError") };
  }

  const d = parsed.data;
  try {
    await ensureHypervTables();
    const existingRes = await dashboardDB.query(
      `SELECT * FROM hyperv_vms WHERE id = $1`,
      [d.id]
    );
    if (!existingRes.rows.length) {
      return { ok: false, error: t("hyperv.server.vmNotFound") };
    }
    const before = existingRes.rows[0] as Record<string, unknown>;

    const updateRes = await dashboardDB.query(
      `
      UPDATE hyperv_vms
      SET
        host_id = $1,
        vm_name = $2,
        ip_address = $3,
        os = $4,
        role = $5,
        status = $6,
        vcpu = $7,
        ram_gb = $8,
        disk_gb = $9,
        generation = $10,
        notes = $11,
        updated_by = $12,
        updated_at = NOW()
      WHERE id = $13
      RETURNING *
      `,
      [
        d.host_id,
        d.vm_name,
        d.ip_address,
        d.os,
        d.role,
        d.status,
        d.vcpu,
        d.ram_gb,
        d.disk_gb,
        d.generation,
        d.notes,
        auth.session.user.email ?? auth.session.user.id,
        d.id,
      ]
    );

    if (!updateRes.rows.length) {
      return { ok: false, error: t("hyperv.server.vmNotFound") };
    }

    const after = updateRes.rows[0] as Record<string, unknown>;
    const diff = computeDiff(before, after, [
      "host_id",
      "vm_name",
      "ip_address",
      "os",
      "role",
      "status",
      "vcpu",
      "ram_gb",
      "disk_gb",
      "generation",
      "notes",
    ]);

    invalidateHypervCache();

    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "hyperv_vm_update",
      resourceType: "hyperv_vm",
      resourceId: String(d.id),
      status: "success",
      details: {
        vm_name: d.vm_name,
        before: diff.before,
        after: diff.after,
        changedFields: diff.changedFields,
      },
    });
    log.info(
      { vmId: d.id, changedFields: diff.changedFields },
      "Updated Hyper-V VM"
    );

    return { ok: true, data: { id: d.id, vm_name: d.vm_name } };
  } catch (err) {
    const friendly = mapHypervPgError(err, "vm", "update", locale);
    const meta = extractPgErrorMeta(err);
    log.error({ err, vmId: d.id }, "Failed to update Hyper-V VM");
    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "hyperv_vm_update",
      resourceType: "hyperv_vm",
      resourceId: String(d.id),
      status: "error",
      details: {
        reason: "database_error",
        error: friendly,
        errorName: meta.errName,
        errorCode: meta.errCode,
        errorMessage: meta.errMessage,
      },
    });
    return { ok: false, error: friendly };
  }
}

export async function deleteHypervVmAction(
  vmId: number
): Promise<HypervActionResult<{ id: number }>> {
  const locale = await getServerLocale();
  const t = createTranslator(locale);
  const auth = await requireAuthorized(
    "HYPERV_EDIT",
    "hyperv_vm_delete",
    "hyperv_vm"
  );
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  if (!Number.isInteger(vmId) || vmId < 1) {
    return { ok: false, error: t("hyperv.server.invalidVmId") };
  }

  try {
    await ensureHypervTables();
    const deleteRes = await dashboardDB.query(
      `DELETE FROM hyperv_vms WHERE id = $1 RETURNING id, vm_name, host_id, ip_address, status`,
      [vmId]
    );
    if (!deleteRes.rows.length) {
      return { ok: false, error: t("hyperv.server.vmNotFound") };
    }
    const existing = deleteRes.rows[0] as Record<string, unknown>;
    invalidateHypervCache();

    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "hyperv_vm_delete",
      resourceType: "hyperv_vm",
      resourceId: String(vmId),
      status: "success",
      details: { before: existing },
    });
    log.info({ vmId }, "Deleted Hyper-V VM");

    return { ok: true, data: { id: vmId } };
  } catch (err) {
    const friendly = mapHypervPgError(err, "vm", "delete", locale);
    const meta = extractPgErrorMeta(err);
    log.error({ err, vmId }, "Failed to delete Hyper-V VM");
    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "hyperv_vm_delete",
      resourceType: "hyperv_vm",
      resourceId: String(vmId),
      status: "error",
      details: {
        reason: "database_error",
        error: friendly,
        errorName: meta.errName,
        errorCode: meta.errCode,
        errorMessage: meta.errMessage,
      },
    });
    return { ok: false, error: friendly };
  }
}

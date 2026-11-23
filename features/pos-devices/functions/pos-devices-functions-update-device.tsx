"use server";

import { revalidateTag, updateTag } from "next/cache";
import { z } from "zod";
import { requireAuthorized } from "@/features/auth/functions/auth-ldap-helper";
import {
  getDeviceById,
  insertDeviceData,
  updateDeviceData,
} from "@/features/pos-devices/queries/valkire-device-queries";
import type { Devices, PosUnitId } from "@/features/pos-devices/types";
import { logAudit } from "@/lib/audit";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { createChildLogger } from "@/lib/logger";

const log = createChildLogger("pos-devices:actions");

const OPTIONAL_IPV4_RE =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

const createDeviceSchema = z.object({
  ValkirePosUnitID: z
    .union([z.string().trim().max(50), z.number().int().positive()])
    .optional(),
  ValkirePosUnitCode: z.number().int().positive().optional(),
  Name: z.string().trim().max(50, "Name must be at most 50 characters").optional(),
  Description: z
    .string()
    .trim()
    .max(50, "Description must be at most 50 characters")
    .optional()
    .nullable(),
  Vehicle: z
    .string()
    .trim()
    .min(1, "Vehicle registration is required")
    .max(50, "Vehicle registration must be at most 50 characters"),
  VehicleType: z.number().int().min(1).max(10).optional().nullable(),
  PosCurrentIPV4: z
    .string()
    .trim()
    .max(50)
    .refine((val) => val === "" || OPTIONAL_IPV4_RE.test(val), {
      message: "PosCurrentIPV4 must be a valid IPv4 address or empty",
    })
    .optional()
    .nullable(),
  FiscBusinessPremiseID: z
    .string()
    .trim()
    .min(1, "FiscBusinessPremiseID is required")
    .max(50, "FiscBusinessPremiseID must be at most 50 characters"),
  FiscElectronicDeviceID: z
    .string()
    .trim()
    .min(1, "FiscElectronicDeviceID is required")
    .max(50, "FiscElectronicDeviceID must be at most 50 characters"),
  FiscInvoiceNo: z.number().int().optional(),
});

const updateDeviceSchema = z.object({
  ValkirePosUnitID: z.union([
    z.string().trim().min(1, "ValkirePosUnitID is required").max(50),
    z.number().int().positive(),
  ]),
  Vehicle: z
    .string()
    .trim()
    .min(1, "Vehicle registration is required")
    .max(50, "Vehicle registration must be at most 50 characters"),
  FiscBusinessPremiseID: z
    .string()
    .trim()
    .min(1, "FiscBusinessPremiseID is required")
    .max(50, "FiscBusinessPremiseID must be at most 50 characters"),
  FiscElectronicDeviceID: z
    .string()
    .trim()
    .min(1, "FiscElectronicDeviceID is required")
    .max(50, "FiscElectronicDeviceID must be at most 50 characters"),
  Name: z
    .string()
    .trim()
    .max(50, "Name must be at most 50 characters")
    .optional()
    .nullable(),
  Description: z
    .string()
    .trim()
    .max(50, "Description must be at most 50 characters")
    .optional()
    .nullable(),
  PosCurrentIPV4: z
    .string()
    .trim()
    .max(50)
    .refine((val) => val === "" || OPTIONAL_IPV4_RE.test(val), {
      message: "PosCurrentIPV4 must be a valid IPv4 address or empty",
    })
    .optional()
    .nullable(),
});

function invalidateDeviceCaches() {
  for (const tag of [
    CACHE_TAGS.posDevices,
    CACHE_TAGS.posDevicesCount,
    CACHE_TAGS.posDevicesOnline,
  ]) {
    try {
      updateTag(tag);
    } catch {
      revalidateTag(tag, { expire: 0 });
    }
  }
}

export type DeviceMutationResult =
  | { ok: true; message: string; device?: Devices }
  | { ok: false; error: string };

export async function createDeviceAction(
  rawInput: unknown
): Promise<DeviceMutationResult> {
  const auth = await requireAuthorized(
    "MOBILE_POS_DEVICES_CREATE",
    "pos_device_create",
    "ValkirePosUnit"
  );
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const parsed = createDeviceSchema.safeParse(rawInput);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? "Neveljavni podatki za POS enoto.";
    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "pos_device_create",
      resourceType: "ValkirePosUnit",
      status: "failure",
      details: {
        reason: "validation_failed",
        issues: parsed.error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
    });
    return { ok: false, error: firstIssue };
  }

  try {
    const created = await insertDeviceData({
      ValkirePosUnitID: parsed.data.ValkirePosUnitID,
      ValkirePosUnitCode: parsed.data.ValkirePosUnitCode,
      Name: parsed.data.Name,
      Description: parsed.data.Description ?? null,
      Vehicle: parsed.data.Vehicle,
      VehicleType: parsed.data.VehicleType ?? 1,
      PosCurrentIPV4: parsed.data.PosCurrentIPV4 || null,
      FiscBusinessPremiseID: parsed.data.FiscBusinessPremiseID,
      FiscElectronicDeviceID: parsed.data.FiscElectronicDeviceID,
      FiscInvoiceNo: parsed.data.FiscInvoiceNo ?? 0,
    });

    invalidateDeviceCaches();

    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "pos_device_create",
      resourceType: "ValkirePosUnit",
      resourceId: String(created.ValkirePosUnitID),
      status: "success",
      details: {
        before: null,
        after: created,
      },
    });

    return {
      ok: true,
      message: "POS enota je bila uspešno dodana.",
      device: created,
    };
  } catch (err) {
    log.error({ err }, "Failed to create POS unit");
    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "pos_device_create",
      resourceType: "ValkirePosUnit",
      status: "error",
      details: { reason: "database_error" },
    });
    return {
      ok: false,
      error: "Napaka pri shranjevanju POS enote v bazo.",
    };
  }
}

export async function updateDeviceAction(
  rawInput: unknown
): Promise<DeviceMutationResult> {
  const auth = await requireAuthorized(
    "MOBILE_POS_DEVICES_EDIT",
    "pos_device_edit",
    "ValkirePosUnit"
  );
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const parsed = updateDeviceSchema.safeParse(rawInput);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? "Neveljavni podatki za posodobitev.";
    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "pos_device_edit",
      resourceType: "ValkirePosUnit",
      status: "failure",
      details: {
        reason: "validation_failed",
        issues: parsed.error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
    });
    return { ok: false, error: firstIssue };
  }

  const unitId: PosUnitId = parsed.data.ValkirePosUnitID;

  try {
    const before = await getDeviceById(unitId);
    await updateDeviceData({
      ValkirePosUnitID: unitId,
      Vehicle: parsed.data.Vehicle,
      FiscBusinessPremiseID: parsed.data.FiscBusinessPremiseID,
      FiscElectronicDeviceID: parsed.data.FiscElectronicDeviceID,
      Name: parsed.data.Name,
      Description: parsed.data.Description,
      PosCurrentIPV4: parsed.data.PosCurrentIPV4,
    });
    const after = (await getDeviceById(unitId)) ?? {
      ...before,
      ...parsed.data,
    };

    invalidateDeviceCaches();

    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "pos_device_edit",
      resourceType: "ValkirePosUnit",
      resourceId: String(unitId),
      status: "success",
      details: {
        before,
        after,
      },
    });

    return {
      ok: true,
      message: "POS enota je bila uspešno posodobljena.",
    };
  } catch (err) {
    log.error({ err, unitId }, "Failed to update POS unit");
    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "pos_device_edit",
      resourceType: "ValkirePosUnit",
      resourceId: String(unitId),
      status: "error",
      details: { reason: "database_error" },
    });
    return {
      ok: false,
      error: "Napaka pri posodabljanju POS enote v bazi.",
    };
  }
}

export const update = async (data: {
  ValkirePosUnitID: PosUnitId;
  Vehicle: string;
  FiscBusinessPremiseID: string;
  FiscElectronicDeviceID: string;
  Name?: string | null;
  Description?: string | null;
  PosCurrentIPV4?: string | null;
}): Promise<DeviceMutationResult> => {
  return updateDeviceAction(data);
};

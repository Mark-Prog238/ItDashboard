"use server";

import { revalidateTag, updateTag } from "next/cache";
import { z } from "zod";
import { requireAuthorized } from "@/features/auth/functions/auth-ldap-helper";
import {
  getUserById,
  insertUserData,
  updateUserData,
} from "@/features/pos-users/queries/valkire-user-queries";
import type { PosUserId, Users } from "@/features/pos-users/types";
import { logAudit } from "@/lib/audit";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { createChildLogger } from "@/lib/logger";

const log = createChildLogger("pos-users:actions");

const createUserSchema = z.object({
  ValkirePosUserCode: z.number().int().positive().optional(),
  FirstName: z
    .string()
    .trim()
    .min(1, "FirstName is required")
    .max(50, "FirstName must be at most 50 characters"),
  LastName: z
    .string()
    .trim()
    .min(1, "LastName is required")
    .max(50, "LastName must be at most 50 characters"),
  Username: z
    .string()
    .trim()
    .min(1, "Username is required")
    .max(50, "Username must be at most 50 characters"),
  initialSecret: z
    .string()
    .trim()
    .min(4, "Initial operator PIN/credential must be at least 4 characters")
    .max(50, "Initial operator credential must be at most 50 characters")
    .optional(),
  VAT: z
    .string()
    .trim()
    .max(50, "VAT must be at most 50 characters")
    .optional()
    .nullable(),
  Email: z
    .string()
    .trim()
    .max(50, "Email must be at most 50 characters")
    .optional()
    .nullable(),
  Phone: z
    .string()
    .trim()
    .max(50, "Phone must be at most 50 characters")
    .optional()
    .nullable(),
  WebAccess: z.number().int().min(0).max(1).optional().nullable(),
});

const updateUserSchema = z.object({
  ValkirePosUserID: z.union([
    z.string().trim().min(1, "ValkirePosUserID is required").max(50),
    z.number().int().positive(),
  ]),
  FirstName: z
    .string()
    .trim()
    .min(1, "FirstName is required")
    .max(50, "FirstName must be at most 50 characters"),
  LastName: z
    .string()
    .trim()
    .min(1, "LastName is required")
    .max(50, "LastName must be at most 50 characters"),
  Username: z
    .string()
    .trim()
    .min(1, "Username is required")
    .max(50, "Username must be at most 50 characters"),
  VAT: z
    .string()
    .trim()
    .max(50, "VAT must be at most 50 characters")
    .optional()
    .nullable(),
  Email: z
    .string()
    .trim()
    .max(50, "Email must be at most 50 characters")
    .optional()
    .nullable(),
  Phone: z
    .string()
    .trim()
    .max(50, "Phone must be at most 50 characters")
    .optional()
    .nullable(),
  WebAccess: z.number().int().min(0).max(1).optional().nullable(),
});

function invalidateUserCaches() {
  for (const tag of [CACHE_TAGS.posUsers, CACHE_TAGS.posUsersCount]) {
    try {
      updateTag(tag);
    } catch {
      revalidateTag(tag, { expire: 0 });
    }
  }
}

export type UserMutationResult =
  | { ok: true; message: string; user?: Users }
  | { ok: false; error: string };

export async function createPosUserAction(
  rawInput: unknown
): Promise<UserMutationResult> {
  const auth = await requireAuthorized(
    "MOBILE_POS_USERS_CREATE",
    "pos_user_create",
    "ValkirePosUser"
  );
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const parsed = createUserSchema.safeParse(rawInput);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? "Neveljavni podatki za operaterja.";
    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "pos_user_create",
      resourceType: "ValkirePosUser",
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
    const created = await insertUserData({
      ValkirePosUserCode: parsed.data.ValkirePosUserCode,
      FirstName: parsed.data.FirstName,
      LastName: parsed.data.LastName,
      Username: parsed.data.Username,
      initialSecret: parsed.data.initialSecret || "BP-POS-INIT",
      VAT: parsed.data.VAT ?? null,
      Email: parsed.data.Email ?? null,
      Phone: parsed.data.Phone ?? null,
      WebAccess: parsed.data.WebAccess ?? 0,
    });

    invalidateUserCaches();

    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "pos_user_create",
      resourceType: "ValkirePosUser",
      resourceId: String(created.ValkirePosUserID),
      status: "success",
      details: {
        before: null,
        after: {
          ValkirePosUserID: created.ValkirePosUserID,
          ValkirePosUserCode: created.ValkirePosUserCode,
          FirstName: created.FirstName,
          LastName: created.LastName,
          Username: created.Username,
          VAT: created.VAT,
          Email: created.Email,
          Phone: created.Phone,
          WebAccess: created.WebAccess,
        },
      },
    });

    return {
      ok: true,
      message: "Operater je bil uspešno dodan.",
      user: created,
    };
  } catch (err) {
    log.error({ err }, "Failed to create POS operator");
    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "pos_user_create",
      resourceType: "ValkirePosUser",
      status: "error",
      details: { reason: "database_error" },
    });
    return {
      ok: false,
      error: "Napaka pri dodajanju operaterja v bazo.",
    };
  }
}

export async function updatePosUserAction(
  rawInput: unknown
): Promise<UserMutationResult> {
  const auth = await requireAuthorized(
    "MOBILE_POS_USERS_EDIT",
    "pos_user_edit",
    "ValkirePosUser"
  );
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const parsed = updateUserSchema.safeParse(rawInput);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? "Neveljavni podatki za posodobitev.";
    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "pos_user_edit",
      resourceType: "ValkirePosUser",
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

  const userId: PosUserId = parsed.data.ValkirePosUserID;

  try {
    const before = await getUserById(userId);
    await updateUserData({
      ValkirePosUserID: userId,
      FirstName: parsed.data.FirstName,
      LastName: parsed.data.LastName,
      Username: parsed.data.Username,
      VAT: parsed.data.VAT ?? null,
      Email: parsed.data.Email,
      Phone: parsed.data.Phone,
      WebAccess: parsed.data.WebAccess,
    });
    const after = (await getUserById(userId)) ?? {
      ...before,
      ...parsed.data,
    };

    invalidateUserCaches();

    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "pos_user_edit",
      resourceType: "ValkirePosUser",
      resourceId: String(userId),
      status: "success",
      details: {
        before,
        after,
      },
    });

    return {
      ok: true,
      message: "Podatki operaterja so bili uspešno posodobljeni.",
    };
  } catch (err) {
    log.error({ err, userId }, "Failed to update POS operator");
    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "pos_user_edit",
      resourceType: "ValkirePosUser",
      resourceId: String(userId),
      status: "error",
      details: { reason: "database_error" },
    });
    return {
      ok: false,
      error: "Napaka pri posodabljanju operaterja v bazi.",
    };
  }
}

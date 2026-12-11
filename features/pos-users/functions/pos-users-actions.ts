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
import { getServerT } from "@/lib/i18n/server";
import type { Translator } from "@/lib/i18n/translate";
import { createChildLogger } from "@/lib/logger";

const log = createChildLogger("pos-users:actions");

function buildOptionalEmailSchema(t: Translator) {
  return z
    .string()
    .trim()
    .max(50, t("posUsers.server.maxLength"))
    .refine(
      (val) => val === "" || z.email().safeParse(val).success,
      t("posUsers.server.invalidEmail")
    )
    .optional()
    .nullable();
}

function buildCreateUserSchema(t: Translator) {
  const maxMsg = t("posUsers.server.maxLength");
  return z.object({
    ValkirePosUserCode: z.number().int().positive().optional(),
    FirstName: z
      .string()
      .trim()
      .min(1, t("posUsers.server.firstNameRequired"))
      .max(50, maxMsg),
    LastName: z
      .string()
      .trim()
      .min(1, t("posUsers.server.lastNameRequired"))
      .max(50, maxMsg),
    Username: z
      .string()
      .trim()
      .min(1, t("posUsers.server.usernameRequired"))
      .max(50, maxMsg),
    initialSecret: z
      .string()
      .trim()
      .min(4, t("posUsers.server.secretMinLength"))
      .max(50, maxMsg)
      .optional(),
    VAT: z.string().trim().max(50, maxMsg).optional().nullable(),
    Email: buildOptionalEmailSchema(t),
    Phone: z.string().trim().max(50, maxMsg).optional().nullable(),
    WebAccess: z.number().int().min(0).max(1).optional().nullable(),
  });
}

function buildUpdateUserSchema(t: Translator) {
  const maxMsg = t("posUsers.server.maxLength");
  return z.object({
    ValkirePosUserID: z.union([
      z.string().trim().min(1, t("posUsers.server.missingUserId")).max(50),
      z.number().int().positive(),
    ]),
    FirstName: z
      .string()
      .trim()
      .min(1, t("posUsers.server.firstNameRequired"))
      .max(50, maxMsg),
    LastName: z
      .string()
      .trim()
      .min(1, t("posUsers.server.lastNameRequired"))
      .max(50, maxMsg),
    Username: z
      .string()
      .trim()
      .min(1, t("posUsers.server.usernameRequired"))
      .max(50, maxMsg),
    VAT: z.string().trim().max(50, maxMsg).optional().nullable(),
    Email: buildOptionalEmailSchema(t),
    Phone: z.string().trim().max(50, maxMsg).optional().nullable(),
    WebAccess: z.number().int().min(0).max(1).optional().nullable(),
  });
}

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
  const t = await getServerT();
  const auth = await requireAuthorized(
    "MOBILE_POS_USERS_CREATE",
    "pos_user_create",
    "ValkirePosUser"
  );
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const parsed = buildCreateUserSchema(t).safeParse(rawInput);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? t("posDevices.validationErrorTitle");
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
      message: t("posUsers.server.createSuccess", {
        id: String(created.ValkirePosUserID),
        name: `${created.FirstName ?? ""} ${created.LastName ?? ""}`.trim(),
      }),
      user: created,
    };
  } catch (err) {
    log.error({ err }, "Failed to create POS operator");
    const errMsg = err instanceof Error ? err.message.slice(0, 300) : String(err).slice(0, 300);
    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "pos_user_create",
      resourceType: "ValkirePosUser",
      status: "error",
      details: {
        reason: "database_error",
        errorName: err instanceof Error ? err.name : "Error",
        errorMessage: errMsg,
      },
    });
    return {
      ok: false,
      error: t("posUsers.server.dbSaveError"),
    };
  }
}

export async function updatePosUserAction(
  rawInput: unknown
): Promise<UserMutationResult> {
  const t = await getServerT();
  const auth = await requireAuthorized(
    "MOBILE_POS_USERS_EDIT",
    "pos_user_edit",
    "ValkirePosUser"
  );
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const parsed = buildUpdateUserSchema(t).safeParse(rawInput);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? t("posDevices.validationErrorTitle");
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
    if (!before) {
      await logAudit({
        userId: auth.session.user.id,
        userEmail: auth.session.user.email,
        action: "pos_user_edit",
        resourceType: "ValkirePosUser",
        resourceId: String(userId),
        status: "failure",
        details: { reason: "not_found" },
      });
      return {
        ok: false,
        error: t("posUsers.server.userNotFound"),
      };
    }

    const updateRes = await updateUserData({
      ValkirePosUserID: userId,
      FirstName: parsed.data.FirstName,
      LastName: parsed.data.LastName,
      Username: parsed.data.Username,
      VAT: parsed.data.VAT ?? null,
      Email: parsed.data.Email,
      Phone: parsed.data.Phone,
      WebAccess: parsed.data.WebAccess,
    });

    if ((updateRes.rowsAffected?.[0] ?? 0) === 0) {
      await logAudit({
        userId: auth.session.user.id,
        userEmail: auth.session.user.email,
        action: "pos_user_edit",
        resourceType: "ValkirePosUser",
        resourceId: String(userId),
        status: "failure",
        details: { reason: "not_found" },
      });
      return {
        ok: false,
        error: t("posUsers.server.userNotFound"),
      };
    }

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
      message: t("posUsers.server.updateSuccess", {
        id: String(userId),
        name: `${parsed.data.FirstName} ${parsed.data.LastName}`.trim(),
      }),
    };
  } catch (err) {
    log.error({ err, userId }, "Failed to update POS operator");
    const errMsg = err instanceof Error ? err.message.slice(0, 300) : String(err).slice(0, 300);
    await logAudit({
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
      action: "pos_user_edit",
      resourceType: "ValkirePosUser",
      resourceId: String(userId),
      status: "error",
      details: {
        reason: "database_error",
        errorName: err instanceof Error ? err.name : "Error",
        errorMessage: errMsg,
      },
    });
    return {
      ok: false,
      error: t("posUsers.server.dbSaveError"),
    };
  }
}

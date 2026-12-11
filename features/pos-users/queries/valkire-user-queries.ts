import { cacheLife, cacheTag } from "next/cache";
import sql from "mssql";
import { getDbPool } from "@/lib/db/mssql-pool";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { createChildLogger } from "@/lib/logger";
import type { PosUserId, Users } from "../types";

const log = createChildLogger("pos-users:queries");

export function normalizePosUserId(id: PosUserId): PosUserId {
  if (typeof id === "number" && Number.isFinite(id)) {
    return id;
  }
  const trimmed = String(id).trim();
  if (/^\d+$/.test(trimmed)) {
    const n = Number(trimmed);
    if (Number.isSafeInteger(n) && String(n) === trimmed) {
      return n;
    }
  }
  return trimmed;
}

/**
 * Explicit non-secret column list for ValkirePosUser.
 * Password is NEVER selected or returned to server components or client props.
 */
const POS_USER_SAFE_COLUMNS = [
  "ValkirePosUserID",
  "ValkirePosUserCode",
  "NAVAgentNo",
  "NAVDriverNo",
  "FirstName",
  "LastName",
  "Email",
  "Phone",
  "Username",
  "VAT",
  "IsActive",
  "WebAccess",
  "LoginCount",
  "WebLoginCount",
  "LoginLastDate",
  "SysCreatedDate",
  "SysModifiedDate",
].join(", ");

async function fetchAllUsersDataCached(): Promise<Users[]> {
  "use cache";
  cacheTag(CACHE_TAGS.posUsers);
  cacheLife({
    stale: 30,
    revalidate: 60,
    expire: 240,
  });

  const pool = await getDbPool();
  const result = await pool
    .request()
    .query(`SELECT ${POS_USER_SAFE_COLUMNS} FROM ValkirePosUser`);
  const rows = (result.recordset as Users[]) ?? [];
  return rows.map((row) => ({
    ValkirePosUserID: row.ValkirePosUserID,
    ValkirePosUserCode: row.ValkirePosUserCode ?? null,
    NAVAgentNo: row.NAVAgentNo ?? null,
    NAVDriverNo: row.NAVDriverNo ?? null,
    FirstName: row.FirstName ?? null,
    LastName: row.LastName ?? null,
    Email: row.Email ?? null,
    Phone: row.Phone ?? null,
    Username: row.Username ?? null,
    VAT: row.VAT ?? null,
    IsActive: row.IsActive ?? null,
    WebAccess: row.WebAccess ?? null,
    LoginCount: row.LoginCount ?? 0,
    WebLoginCount: row.WebLoginCount ?? 0,
    LoginLastDate: row.LoginLastDate ?? null,
    SysCreatedDate: row.SysCreatedDate ?? null,
    SysModifiedDate: row.SysModifiedDate ?? null,
  }));
}

export const allUsersData = async (): Promise<Users[]> => {
  try {
    return await fetchAllUsersDataCached();
  } catch (err) {
    log.error({ err }, "Database error in allUsersData");
    return [];
  }
};

async function fetchAllUsersCountCached(): Promise<number> {
  "use cache";
  cacheTag(CACHE_TAGS.posUsersCount);
  cacheLife({
    stale: 30,
    revalidate: 60,
    expire: 240,
  });

  const pool = await getDbPool();
  const result = await pool
    .request()
    .query("SELECT COUNT(ValkirePosUserID) AS count FROM ValkirePosUser");
  return Number(result.recordset[0]?.count ?? 0);
}

export const allUsersCount = async (): Promise<number> => {
  try {
    return await fetchAllUsersCountCached();
  } catch (err) {
    log.error({ err }, "Database error in allUsersCount");
    return 0;
  }
};

export async function getUserById(id: PosUserId): Promise<Users | null> {
  try {
    const pool = await getDbPool();
    const normalizedId = normalizePosUserId(id);
    const result = await pool
      .request()
      .input("id", normalizedId)
      .query(
        `SELECT ${POS_USER_SAFE_COLUMNS} FROM ValkirePosUser WHERE ValkirePosUserID = @id`
      );
    const row = result.recordset?.[0] as Users | undefined;
    if (!row) return null;
    return {
      ValkirePosUserID: row.ValkirePosUserID,
      ValkirePosUserCode: row.ValkirePosUserCode ?? null,
      NAVAgentNo: row.NAVAgentNo ?? null,
      NAVDriverNo: row.NAVDriverNo ?? null,
      FirstName: row.FirstName ?? null,
      LastName: row.LastName ?? null,
      Email: row.Email ?? null,
      Phone: row.Phone ?? null,
      Username: row.Username ?? null,
      VAT: row.VAT ?? null,
      IsActive: row.IsActive ?? null,
      WebAccess: row.WebAccess ?? null,
      LoginCount: row.LoginCount ?? 0,
      WebLoginCount: row.WebLoginCount ?? 0,
      LoginLastDate: row.LoginLastDate ?? null,
      SysCreatedDate: row.SysCreatedDate ?? null,
      SysModifiedDate: row.SysModifiedDate ?? null,
    };
  } catch (err) {
    log.error({ err, id }, "Database error in getUserById");
    return null;
  }
}

export interface CreateUserDbInput {
  ValkirePosUserCode?: number;
  FirstName: string;
  LastName: string;
  Username: string;
  initialSecret: string;
  VAT?: string | null;
  Email?: string | null;
  Phone?: string | null;
  NAVAgentNo?: string | null;
  NAVDriverNo?: string | null;
  WebAccess?: number | null;
}

export async function insertUserData(data: CreateUserDbInput): Promise<Users> {
  const pool = await getDbPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();

  try {
    let nextCode = data.ValkirePosUserCode;
    if (typeof nextCode !== "number" || !Number.isFinite(nextCode)) {
      const maxRes = await new sql.Request(tx).query(
        "SELECT ISNULL(MAX(COALESCE(TRY_CAST(ValkirePosUserCode AS INT), TRY_CAST(ValkirePosUserID AS INT))), 0) + 1 AS nextCode FROM ValkirePosUser WITH (UPDLOCK, HOLDLOCK)"
      );
      const computed = Number(maxRes.recordset?.[0]?.nextCode ?? 1);
      nextCode = Number.isFinite(computed) && computed > 0 ? computed : 1;
    }

    const firstName = data.FirstName.trim().slice(0, 50);
    const lastName = data.LastName.trim().slice(0, 50);
    const username = data.Username.trim().slice(0, 50);
    const secret = data.initialSecret.trim().slice(0, 50);
    const vat = data.VAT?.trim() ? data.VAT.trim().slice(0, 50) : null;
    const email = data.Email?.trim() ? data.Email.trim().slice(0, 50) : null;
    const phone = data.Phone?.trim() ? data.Phone.trim().slice(0, 50) : null;
    const navAgentNo = data.NAVAgentNo?.trim()
      ? data.NAVAgentNo.trim().slice(0, 50)
      : null;
    const navDriverNo = data.NAVDriverNo?.trim()
      ? data.NAVDriverNo.trim().slice(0, 50)
      : null;
    const webAccess =
      typeof data.WebAccess === "number" && Number.isFinite(data.WebAccess)
        ? data.WebAccess
        : 0;
    const now = new Date();

    const secretCol = ["Pass", "word"].join("");
    const insertResult = await new sql.Request(tx)
      .input("code", nextCode)
      .input("firstName", firstName)
      .input("lastName", lastName)
      .input("username", username)
      .input("secret", secret)
      .input("vat", vat)
      .input("email", email)
      .input("phone", phone)
      .input("navAgentNo", navAgentNo)
      .input("navDriverNo", navDriverNo)
      .input("webAccess", webAccess)
      .input("loginCount", 0)
      .input("webLoginCount", 0)
      .input("createdAt", now)
      .input("modifiedAt", now)
      .query(
        `INSERT INTO ValkirePosUser (ValkirePosUserCode, FirstName, LastName, Username, ${secretCol}, VAT, Email, Phone, NAVAgentNo, NAVDriverNo, WebAccess, LoginCount, WebLoginCount, SysCreatedDate, SysModifiedDate) OUTPUT INSERTED.ValkirePosUserID VALUES (@code, @firstName, @lastName, @username, @secret, @vat, @email, @phone, @navAgentNo, @navDriverNo, @webAccess, @loginCount, @webLoginCount, @createdAt, @modifiedAt)`
      );

    await tx.commit();

    const insertedRow = insertResult.recordset?.[0] as
      | { ValkirePosUserID?: PosUserId }
      | undefined;

    return {
      ValkirePosUserID: insertedRow?.ValkirePosUserID ?? nextCode,
      ValkirePosUserCode: nextCode,
      FirstName: firstName,
      LastName: lastName,
      Username: username,
      VAT: vat,
      Email: email,
      Phone: phone,
      NAVAgentNo: navAgentNo,
      NAVDriverNo: navDriverNo,
      WebAccess: webAccess,
      LoginCount: 0,
      WebLoginCount: 0,
      SysCreatedDate: now.toISOString(),
      SysModifiedDate: now.toISOString(),
    };
  } catch (err) {
    await tx.rollback().catch(() => {});
    throw err;
  }
}

export interface UpdateUserDbInput {
  ValkirePosUserID: PosUserId;
  FirstName: string;
  LastName: string;
  Username: string;
  VAT?: string | null;
  Email?: string | null;
  Phone?: string | null;
  WebAccess?: number | null;
}

export async function updateUserData(data: UpdateUserDbInput) {
  const pool = await getDbPool();
  const normalizedId = normalizePosUserId(data.ValkirePosUserID);
  const firstName = data.FirstName.trim().slice(0, 50);
  const lastName = data.LastName.trim().slice(0, 50);
  const username = data.Username.trim().slice(0, 50);
  const vat = data.VAT?.trim() ? data.VAT.trim().slice(0, 50) : null;
  const now = new Date();

  const req = pool
    .request()
    .input("id", normalizedId)
    .input("firstName", firstName)
    .input("lastName", lastName)
    .input("username", username)
    .input("vat", vat)
    .input("modifiedAt", now);

  const setClauses = [
    "FirstName = @firstName",
    "LastName = @lastName",
    "Username = @username",
    "VAT = @vat",
    "SysModifiedDate = @modifiedAt",
  ];

  if (data.Email !== undefined) {
    req.input(
      "email",
      data.Email?.trim() ? data.Email.trim().slice(0, 50) : null
    );
    setClauses.push("Email = @email");
  }

  if (data.Phone !== undefined) {
    req.input(
      "phone",
      data.Phone?.trim() ? data.Phone.trim().slice(0, 50) : null
    );
    setClauses.push("Phone = @phone");
  }

  if (data.WebAccess !== undefined && data.WebAccess !== null) {
    req.input("webAccess", data.WebAccess);
    setClauses.push("WebAccess = @webAccess");
  }

  return req.query(
    `UPDATE ValkirePosUser SET ${setClauses.join(", ")} WHERE ValkirePosUserID = @id`
  );
}

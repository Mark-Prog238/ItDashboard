import { cacheLife, cacheTag } from "next/cache";
import { getDbPool } from "@/lib/db/mssql-pool";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { createChildLogger } from "@/lib/logger";
import type { Devices, PosUnitId } from "../types";

const log = createChildLogger("pos-devices:queries");

export function normalizePosUnitId(id: PosUnitId): PosUnitId {
  if (typeof id === "number" && Number.isFinite(id)) {
    return id;
  }
  const trimmed = String(id).trim();
  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed);
  }
  return trimmed;
}

const POS_UNIT_SELECT_COLUMNS = [
  "ValkirePosUnitID",
  "ValkirePosUnitCode",
  "Name",
  "Description",
  "Vehicle",
  "VehicleType",
  "PosCurrentIPV4",
  "FiscBusinessPremiseID",
  "FiscElectronicDeviceID",
  "FiscInvoiceNo",
  "PosConnectStartLast",
  "PosVersionApp",
  "PosOperationMode",
  "PosCurrentBatteryLevel",
  "PosConnectCount",
  "SysCreatedDate",
  "SysModifiedDate",
].join(", ");

async function fetchAllDevicesDataCached(): Promise<Devices[]> {
  "use cache";
  cacheTag(CACHE_TAGS.posDevices);
  cacheLife({
    stale: 30,
    revalidate: 60,
    expire: 240,
  });

  const pool = await getDbPool();
  const result = await pool
    .request()
    .query(
      `SELECT ${POS_UNIT_SELECT_COLUMNS} FROM ValkirePosUnit ORDER BY PosConnectStartLast DESC`
    );
  return (result.recordset as Devices[]) ?? [];
}

export const allDevicesData = async (): Promise<Devices[]> => {
  try {
    return await fetchAllDevicesDataCached();
  } catch (err) {
    log.error({ err }, "Database error in allDevicesData");
    return [];
  }
};

async function fetchAllDevicesCountCached(): Promise<number> {
  "use cache";
  cacheTag(CACHE_TAGS.posDevicesCount);
  cacheLife({
    stale: 30,
    revalidate: 60,
    expire: 240,
  });

  const pool = await getDbPool();
  const result = await pool
    .request()
    .query("SELECT COUNT(ValkirePosUnitID) AS count FROM ValkirePosUnit");
  return Number(result.recordset[0]?.count ?? 0);
}

export const allDevicesCount = async (): Promise<number> => {
  try {
    return await fetchAllDevicesCountCached();
  } catch (err) {
    log.error({ err }, "Database error in allDevicesCount");
    return 0;
  }
};

async function fetchOnlineDevicesCountCached(): Promise<number> {
  "use cache";
  cacheTag(CACHE_TAGS.posDevicesOnline);
  cacheLife({
    stale: 30,
    revalidate: 60,
    expire: 240,
  });

  const pool = await getDbPool();
  const result = await pool
    .request()
    .query(
      "SELECT COUNT(PosCurrentIPV4) AS count FROM ValkirePosUnit WHERE PosCurrentIPV4 IS NOT NULL AND PosCurrentIPV4 <> ''"
    );
  return Number(result.recordset[0]?.count ?? 0);
}

export const onlineDevicesCount = async (): Promise<number> => {
  try {
    return await fetchOnlineDevicesCountCached();
  } catch (err) {
    log.error({ err }, "Database error in onlineDevicesCount");
    return 0;
  }
};

export async function getDeviceById(id: PosUnitId): Promise<Devices | null> {
  try {
    const pool = await getDbPool();
    const normalizedId = normalizePosUnitId(id);
    const result = await pool
      .request()
      .input("id", normalizedId)
      .query(
        `SELECT ${POS_UNIT_SELECT_COLUMNS} FROM ValkirePosUnit WHERE ValkirePosUnitID = @id`
      );
    return (result.recordset?.[0] as Devices | undefined) ?? null;
  } catch (err) {
    log.error({ err, id }, "Database error in getDeviceById");
    return null;
  }
}

export interface CreateDeviceDbInput {
  ValkirePosUnitID?: PosUnitId;
  ValkirePosUnitCode?: number;
  Name?: string;
  Description?: string | null;
  Vehicle: string;
  VehicleType?: number | null;
  PosCurrentIPV4?: string | null;
  FiscBusinessPremiseID: string;
  FiscElectronicDeviceID: string;
  FiscInvoiceNo?: number;
}

export async function insertDeviceData(
  data: CreateDeviceDbInput
): Promise<Devices> {
  const pool = await getDbPool();

  let targetId: PosUnitId | undefined =
    data.ValkirePosUnitID !== undefined &&
    String(data.ValkirePosUnitID).trim() !== ""
      ? normalizePosUnitId(data.ValkirePosUnitID)
      : undefined;

  if (targetId === undefined) {
    const existingRes = await pool
      .request()
      .query("SELECT ValkirePosUnitID FROM ValkirePosUnit");
    const rows = (existingRes.recordset as Array<{ ValkirePosUnitID: PosUnitId }>) ?? [];
    let maxNumericId = 0;
    for (const r of rows) {
      const n = Number(r.ValkirePosUnitID);
      if (Number.isFinite(n) && n > maxNumericId) {
        maxNumericId = n;
      }
    }
    targetId = maxNumericId > 0 ? maxNumericId + 1 : rows.length + 1;
  }

  const numericIdFallback =
    typeof targetId === "number" && Number.isFinite(targetId) ? targetId : 1;
  const code =
    typeof data.ValkirePosUnitCode === "number" &&
    Number.isFinite(data.ValkirePosUnitCode)
      ? data.ValkirePosUnitCode
      : numericIdFallback;
  const name = (data.Name?.trim() || data.Vehicle.trim()).slice(0, 50);
  const description = data.Description?.trim()
    ? data.Description.trim().slice(0, 50)
    : null;
  const vehicle = data.Vehicle.trim().slice(0, 50);
  const vehicleType =
    typeof data.VehicleType === "number" && Number.isFinite(data.VehicleType)
      ? data.VehicleType
      : 1;
  const ipv4 = data.PosCurrentIPV4?.trim()
    ? data.PosCurrentIPV4.trim().slice(0, 50)
    : null;
  const premiseId = data.FiscBusinessPremiseID.trim().slice(0, 50);
  const deviceId = data.FiscElectronicDeviceID.trim().slice(0, 50);
  const invoiceNo =
    typeof data.FiscInvoiceNo === "number" && Number.isFinite(data.FiscInvoiceNo)
      ? data.FiscInvoiceNo
      : 0;
  const now = new Date();

  await pool
    .request()
    .input("id", targetId)
    .input("code", code)
    .input("name", name)
    .input("description", description)
    .input("reg", vehicle)
    .input("vehicleType", vehicleType)
    .input("ipv4", ipv4)
    .input("premiseId", premiseId)
    .input("deviceId", deviceId)
    .input("invoiceNo", invoiceNo)
    .input("createdAt", now)
    .input("modifiedAt", now)
    .query(
      "INSERT INTO ValkirePosUnit (ValkirePosUnitID, ValkirePosUnitCode, Name, Description, Vehicle, VehicleType, PosCurrentIPV4, FiscBusinessPremiseID, FiscElectronicDeviceID, FiscInvoiceNo, SysCreatedDate, SysModifiedDate) VALUES (@id, @code, @name, @description, @reg, @vehicleType, @ipv4, @premiseId, @deviceId, @invoiceNo, @createdAt, @modifiedAt)"
    );

  return {
    ValkirePosUnitID: targetId,
    ValkirePosUnitCode: code,
    Name: name,
    Description: description,
    Vehicle: vehicle,
    VehicleType: vehicleType,
    PosCurrentIPV4: ipv4,
    FiscBusinessPremiseID: premiseId,
    FiscElectronicDeviceID: deviceId,
    FiscInvoiceNo: invoiceNo,
    PosConnectStartLast: null,
    SysCreatedDate: now.toISOString(),
    SysModifiedDate: now.toISOString(),
  };
}

export interface UpdateDeviceDbInput {
  ValkirePosUnitID: PosUnitId;
  Vehicle: string;
  FiscBusinessPremiseID: string;
  FiscElectronicDeviceID: string;
  Name?: string | null;
  Description?: string | null;
  PosCurrentIPV4?: string | null;
}

export const updateDeviceData = async (data: UpdateDeviceDbInput) => {
  const pool = await getDbPool();
  const normalizedId = normalizePosUnitId(data.ValkirePosUnitID);
  const vehicle = data.Vehicle.trim().slice(0, 50);
  const premiseId = data.FiscBusinessPremiseID.trim().slice(0, 50);
  const deviceId = data.FiscElectronicDeviceID.trim().slice(0, 50);
  const now = new Date();

  const req = pool
    .request()
    .input("id", normalizedId)
    .input("reg", vehicle)
    .input("premiseId", premiseId)
    .input("deviceId", deviceId)
    .input("modifiedAt", now);

  const setClauses = [
    "Vehicle = @reg",
    "FiscBusinessPremiseID = @premiseId",
    "FiscElectronicDeviceID = @deviceId",
    "SysModifiedDate = @modifiedAt",
  ];

  if (data.Name !== undefined && data.Name !== null && data.Name.trim() !== "") {
    req.input("name", data.Name.trim().slice(0, 50));
    setClauses.push("Name = @name");
  }

  if (data.Description !== undefined) {
    req.input(
      "description",
      data.Description?.trim() ? data.Description.trim().slice(0, 50) : null
    );
    setClauses.push("Description = @description");
  }

  if (data.PosCurrentIPV4 !== undefined) {
    req.input(
      "ipv4",
      data.PosCurrentIPV4?.trim()
        ? data.PosCurrentIPV4.trim().slice(0, 50)
        : null
    );
    setClauses.push("PosCurrentIPV4 = @ipv4");
  }

  const result = await req.query(
    `UPDATE ValkirePosUnit SET ${setClauses.join(", ")} WHERE ValkirePosUnitID = @id`
  );

  return result;
};

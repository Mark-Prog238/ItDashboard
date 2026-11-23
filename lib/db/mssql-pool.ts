import sql from "mssql";
import { createChildLogger } from "@/lib/logger";

const log = createChildLogger("db:mssql");

const globalForSql = globalThis as unknown as {
  mssqlPool?: sql.ConnectionPool;
  mssqlPoolPromise?: Promise<sql.ConnectionPool>;
};

export async function getDbPool(): Promise<sql.ConnectionPool> {
  // 1. Reuse existing active connection if healthy across all environments (including production)
  if (globalForSql.mssqlPool?.connected) {
    return globalForSql.mssqlPool;
  }

  // 2. Deduplicate concurrent cold-start connection attempts
  if (globalForSql.mssqlPoolPromise) {
    return globalForSql.mssqlPoolPromise;
  }

  const dbUrl = process.env.VALKIRE_DATABASE_URL;
  if (!dbUrl) {
    throw new Error("VALKIRE_DATABASE_URL is missing in environment");
  }

  const pool = new sql.ConnectionPool(dbUrl);

  pool.on("error", (err) => {
    log.error({ err }, "MSSQL pool error; resetting cached pool");
    if (globalForSql.mssqlPool === pool) {
      globalForSql.mssqlPool = undefined;
    }
    globalForSql.mssqlPoolPromise = undefined;
  });

  pool.on("close", () => {
    log.warn("MSSQL pool closed; clearing cached pool reference");
    if (globalForSql.mssqlPool === pool) {
      globalForSql.mssqlPool = undefined;
    }
    globalForSql.mssqlPoolPromise = undefined;
  });

  const connectPromise = pool
    .connect()
    .then((connectedPool) => {
      globalForSql.mssqlPool = connectedPool;
      globalForSql.mssqlPoolPromise = undefined;
      return connectedPool;
    })
    .catch((err) => {
      globalForSql.mssqlPool = undefined;
      globalForSql.mssqlPoolPromise = undefined;
      log.error({ err }, "Failed to establish MSSQL connection pool");
      throw err;
    });

  globalForSql.mssqlPoolPromise = connectPromise;
  return connectPromise;
}

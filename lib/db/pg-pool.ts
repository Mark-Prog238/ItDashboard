import { Pool } from "pg";
import { createChildLogger } from "@/lib/logger";

const log = createChildLogger("db:pg");

const globalForPg = globalThis as unknown as {
  dashboardDB?: Pool;
  dashboardDBErrorListenerAttached?: boolean;
};

export const dashboardDB: Pool =
  globalForPg.dashboardDB ??
  new Pool({
    host: process.env.DATABASE_HOST,
    user: process.env.DATABASE_USER,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
  });

// Cache the singleton pool across all environments (including production)
globalForPg.dashboardDB = dashboardDB;

if (!globalForPg.dashboardDBErrorListenerAttached) {
  dashboardDB.on("error", (err) => {
    log.error({ err }, "Unexpected PostgreSQL dashboardDB pool error");
  });
  globalForPg.dashboardDBErrorListenerAttached = true;
}


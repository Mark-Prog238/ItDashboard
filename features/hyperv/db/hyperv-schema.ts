import { dashboardDB } from "@/lib/db/pg-pool";
import { createChildLogger } from "@/lib/logger";

const log = createChildLogger("hyperv:db");

let hypervTablesInitPromise: Promise<void> | null = null;

export async function ensureHypervTables(): Promise<void> {
  if (!hypervTablesInitPromise) {
    hypervTablesInitPromise = (async () => {
      await dashboardDB.query(`
        CREATE TABLE IF NOT EXISTS hyperv_hosts (
          id SERIAL PRIMARY KEY,
          hostname TEXT NOT NULL UNIQUE,
          ip_address TEXT NULL,
          cluster_name TEXT NULL,
          location TEXT NULL,
          os_version TEXT NULL,
          role TEXT NULL,
          cpu_cores INTEGER NULL CHECK (cpu_cores IS NULL OR cpu_cores >= 0),
          ram_gb INTEGER NULL CHECK (ram_gb IS NULL OR ram_gb >= 0),
          storage_tb NUMERIC(10, 2) NULL CHECK (storage_tb IS NULL OR storage_tb >= 0),
          status TEXT NOT NULL DEFAULT 'online'
            CHECK (status IN ('online', 'offline', 'maintenance', 'decommissioned')),
          notes TEXT NULL,
          created_by TEXT NULL,
          updated_by TEXT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      await dashboardDB.query(`
        CREATE TABLE IF NOT EXISTS hyperv_vms (
          id SERIAL PRIMARY KEY,
          host_id INTEGER NOT NULL REFERENCES hyperv_hosts(id) ON DELETE RESTRICT,
          vm_name TEXT NOT NULL,
          ip_address TEXT NULL,
          os TEXT NULL,
          role TEXT NULL,
          status TEXT NOT NULL DEFAULT 'running'
            CHECK (status IN ('running', 'stopped', 'paused', 'maintenance', 'decommissioned')),
          vcpu INTEGER NOT NULL DEFAULT 2 CHECK (vcpu >= 1 AND vcpu <= 512),
          ram_gb NUMERIC(10, 2) NOT NULL DEFAULT 4 CHECK (ram_gb > 0 AND ram_gb <= 16384),
          disk_gb INTEGER NULL CHECK (disk_gb IS NULL OR disk_gb >= 0),
          generation SMALLINT NULL CHECK (generation IS NULL OR generation IN (1, 2)),
          notes TEXT NULL,
          created_by TEXT NULL,
          updated_by TEXT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT uq_hyperv_vms_host_vm_name UNIQUE (host_id, vm_name)
        );
      `);

      await dashboardDB.query(`
        CREATE INDEX IF NOT EXISTS idx_hyperv_hosts_hostname_lower
          ON hyperv_hosts (LOWER(hostname));
      `);
      await dashboardDB.query(`
        CREATE INDEX IF NOT EXISTS idx_hyperv_hosts_status
          ON hyperv_hosts (status);
      `);
      await dashboardDB.query(`
        CREATE INDEX IF NOT EXISTS idx_hyperv_hosts_ip_address
          ON hyperv_hosts (ip_address);
      `);
      await dashboardDB.query(`
        CREATE INDEX IF NOT EXISTS idx_hyperv_vms_host_id
          ON hyperv_vms (host_id);
      `);
      await dashboardDB.query(`
        CREATE INDEX IF NOT EXISTS idx_hyperv_vms_status
          ON hyperv_vms (status);
      `);
      await dashboardDB.query(`
        CREATE INDEX IF NOT EXISTS idx_hyperv_vms_vm_name_lower
          ON hyperv_vms (LOWER(vm_name));
      `);
      await dashboardDB.query(`
        CREATE INDEX IF NOT EXISTS idx_hyperv_vms_ip_address
          ON hyperv_vms (ip_address);
      `);
    })().catch((err) => {
      hypervTablesInitPromise = null;
      log.error({ err }, "Failed to initialize Hyper-V Postgres tables");
      throw err;
    });
  }

  return hypervTablesInitPromise;
}

export function mapHypervPgError(
  err: unknown,
  entity: "host" | "vm",
  operation: "create" | "update" | "delete"
): string {
  const code =
    err && typeof err === "object" && "code" in err
      ? String((err as { code?: unknown }).code ?? "")
      : "";

  if (code === "23505") {
    return entity === "host"
      ? "A Hyper-V host with that hostname already exists."
      : "A virtual machine with that name already exists on the selected host.";
  }

  if (code === "23503") {
    if (entity === "host" && operation === "delete") {
      return "Cannot delete Hyper-V host while virtual machines are still assigned to it.";
    }
    return "The selected parent Hyper-V host does not exist.";
  }

  if (code === "23514") {
    return "One or more resource values failed database constraint checks.";
  }

  return `Failed to ${operation} Hyper-V ${entity}. Please try again.`;
}

import { dashboardDB } from "@/lib/db/pg-pool";
import { createChildLogger } from "@/lib/logger";

const log = createChildLogger("auth:queries");

let adUserGroupsTablePromise: Promise<void> | null = null;

export async function ensureAdUserGroupsTable(): Promise<void> {
  if (!adUserGroupsTablePromise) {
    adUserGroupsTablePromise = dashboardDB
      .query(`
        CREATE TABLE IF NOT EXISTS ad_user_groups (
          user_id TEXT PRIMARY KEY,
          user_groups TEXT[] NOT NULL DEFAULT '{}',
          last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `)
      .then(() => undefined)
      .catch((err) => {
        adUserGroupsTablePromise = null;
        throw err;
      });
  }

  return adUserGroupsTablePromise;
}

export async function getUserGroups(userId: string): Promise<string[] | null> {
  try {
    await ensureAdUserGroupsTable();
    const res = await dashboardDB.query<{ user_groups: string[] | null }>(
      `SELECT user_groups FROM ad_user_groups WHERE user_id = $1`,
      [userId]
    );
    if (res.rows.length === 0) {
      return null;
    }
    const groups = res.rows[0]?.user_groups;
    return Array.isArray(groups) ? groups : null;
  } catch (error) {
    log.error({ err: error, userId }, "Error fetching user AD groups");
    return null;
  }
}

export async function updateUserGroups(
  userId: string,
  groups: string[]
): Promise<boolean> {
  try {
    await ensureAdUserGroupsTable();
    await dashboardDB.query(
      `INSERT INTO ad_user_groups (user_id, user_groups, last_updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (user_id)
       DO UPDATE SET
         user_groups = EXCLUDED.user_groups,
         last_updated_at = NOW()`,
      [userId, groups]
    );

    return true;
  } catch (error) {
    log.error({ err: error, userId }, "Error updating user AD groups");
    return false;
  }
}

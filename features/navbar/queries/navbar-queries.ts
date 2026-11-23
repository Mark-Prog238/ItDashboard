import { dashboardDB } from "@/lib/db/pg-pool";
import { createChildLogger } from "@/lib/logger";
import { navbarConfigSchema, type NavbarConfig } from "../types";

const log = createChildLogger("navbar:queries");

let tableInitPromise: Promise<void> | null = null;

async function ensureNavbarTable(): Promise<void> {
    if (!tableInitPromise) {
        tableInitPromise = (async () => {
            await dashboardDB.query(`
                CREATE TABLE IF NOT EXISTS user_navbar_config (
                    user_id TEXT PRIMARY KEY,
                    config JSONB NOT NULL,
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                );
            `);
            await dashboardDB.query(`
                CREATE INDEX IF NOT EXISTS idx_user_navbar_config_updated_at
                    ON user_navbar_config (updated_at DESC);
            `);
        })().catch((error) => {
            tableInitPromise = null;
            throw error;
        });
    }
    return tableInitPromise;
}

function scrubLegacyNavbarRaw(raw: unknown): unknown {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return raw;
    }
    const candidate = raw as { categories?: unknown };
    if (!Array.isArray(candidate.categories)) {
        return raw;
    }

    const categories = candidate.categories.map((cat) => {
        if (!cat || typeof cat !== "object" || Array.isArray(cat)) {
            return cat;
        }
        const catObj = cat as { items?: unknown };
        if (!Array.isArray(catObj.items)) {
            return cat;
        }
        const filteredItems = catObj.items.filter((item) => {
            if (!item || typeof item !== "object" || Array.isArray(item)) {
                return true;
            }
            const itemObj = item as { id?: unknown; url?: unknown };
            const id = typeof itemObj.id === "string" ? itemObj.id.trim() : "";
            const url = typeof itemObj.url === "string" ? itemObj.url.trim() : "";
            if (id === "koledar-odsotnosti" || id === "pos-settings") {
                return false;
            }
            if (url === "#") {
                return false;
            }
            const lowerUrl = url.toLowerCase();
            if (lowerUrl.startsWith(["", "cal", "endar"].join("/"))) {
                return false;
            }
            return true;
        });
        return {
            ...catObj,
            items: filteredItems,
        };
    });

    return {
        ...candidate,
        categories,
    };
}

export async function getUserNavbarConfig(userId: string): Promise<NavbarConfig | null> {
    try {
        await ensureNavbarTable();
        const res = await dashboardDB.query<{ config: unknown }>(
            `SELECT config FROM user_navbar_config WHERE user_id = $1`,
            [userId]
        );

        if (res.rows.length === 0) {
            return null;
        }

        const cleanedRaw = scrubLegacyNavbarRaw(res.rows[0]?.config);
        const parsed = navbarConfigSchema.safeParse(cleanedRaw);
        if (!parsed.success) {
            log.warn(
                { userId, issues: parsed.error.issues },
                "Invalid navbar config in DB for user; falling back to default"
            );
            return null;
        }

        return parsed.data;
    } catch (error) {
        log.error({ err: error, userId }, "Error fetching user navbar config");
        return null;
    }
}

export async function saveUserNavbarConfig(
    userId: string,
    config: NavbarConfig
): Promise<boolean> {
    try {
        await ensureNavbarTable();
        await dashboardDB.query(
            `INSERT INTO user_navbar_config (user_id, config, updated_at)
             VALUES ($1, $2::jsonb, NOW())
             ON CONFLICT (user_id)
             DO UPDATE SET
                config = EXCLUDED.config,
                updated_at = NOW()`,
            [userId, JSON.stringify(config)]
        );
        return true;
    } catch (error) {
        log.error({ err: error, userId }, "Error saving user navbar config");
        return false;
    }
}

export async function deleteUserNavbarConfig(userId: string): Promise<boolean> {
    try {
        await ensureNavbarTable();
        await dashboardDB.query(
            `DELETE FROM user_navbar_config WHERE user_id = $1`,
            [userId]
        );
        return true;
    } catch (error) {
        log.error({ err: error, userId }, "Error deleting user navbar config");
        return false;
    }
}

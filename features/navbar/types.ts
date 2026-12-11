import { z } from "zod";
import type { PagePermission } from "@/configs/auth/page-group-permisions";

export function isSafeNavUrl(url: string): boolean {
    const trimmed = url.trim();
    if (!trimmed || trimmed === "#") return false;
    if (/[\u0000-\u001F\u007F]/.test(trimmed)) return false;

    const lower = trimmed.toLowerCase();
    if (
        lower.startsWith("javascript:") ||
        lower.startsWith("data:") ||
        lower.startsWith("vbscript:")
    ) {
        return false;
    }

    if (trimmed.startsWith("/")) {
        return !trimmed.startsWith("//") && !trimmed.startsWith("/\\");
    }

    try {
        const parsed = new URL(trimmed);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
        return false;
    }
}

export function extractInternalPathname(url: string): string | null {
    const trimmed = url.trim();
    if (!trimmed || !trimmed.startsWith("/")) {
        return null;
    }
    if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
        return null;
    }
    const qIndex = trimmed.search(/[?#]/);
    const rawPath = qIndex === -1 ? trimmed : trimmed.slice(0, qIndex);
    const normalized = rawPath.toLowerCase().replace(/\/+$/, "");
    return normalized || "/";
}

export const navItemSchema = z.object({
    id: z.string().trim().min(1).max(80),
    title: z
        .string()
        .trim()
        .min(1, "Link name is required")
        .max(60, "Link name is too long"),
    url: z
        .string()
        .trim()
        .min(1, "URL is required")
        .max(500, "URL is too long")
        .refine(
            isSafeNavUrl,
            "URL must be an internal path (e.g. /dashboard) or http(s):// link"
        ),
    icon: z.string().trim().min(1).max(50),
    target: z.enum(["", "_blank"]),
    hidden: z.boolean().optional(),
});

export const navCategorySchema = z.object({
    id: z.string().trim().min(1).max(80),
    title: z
        .string()
        .trim()
        .min(1, "Category name is required")
        .max(60, "Category name is too long"),
    icon: z.string().trim().min(1).max(50),
    hidden: z.boolean().optional(),
    items: z.array(navItemSchema).max(50, "Too many items in one category"),
});

export const navbarConfigSchema = z.object({
    categories: z.array(navCategorySchema).max(30, "Too many categories"),
});

export type NavItemConfig = z.infer<typeof navItemSchema>;
export type NavCategoryConfig = z.infer<typeof navCategorySchema>;
export type NavbarConfig = z.infer<typeof navbarConfigSchema>;

export interface NavCatalogItem {
    id: string;
    title: string;
    url: string;
    icon: string;
    target: "" | "_blank";
    requiredAnyPermissions?: readonly PagePermission[];
    defaultVisible: boolean;
    description?: string;
}

export interface NavCatalogCategory {
    id: string;
    title: string;
    icon: string;
    defaultVisible: boolean;
    items: NavCatalogItem[];
}

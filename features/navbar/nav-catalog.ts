import type { PagePermission } from "@/configs/auth/page-group-permisions";
import { hasGroupsPermission } from "@/features/auth/functions/auth-ldap-helper";
import {
    isSafeNavUrl,
    type NavbarConfig,
    type NavCatalogCategory,
    type NavCategoryConfig,
} from "./types";

export const NAV_CATALOG: readonly NavCatalogCategory[] = [
    {
        id: "overview",
        title: "Overview",
        icon: "LayoutDashboard",
        defaultVisible: true,
        items: [
            {
                id: "dashboard",
                title: "Dashboard",
                url: "/dashboard",
                icon: "LayoutDashboard",
                target: "",
                defaultVisible: true,
                description: "Unified IT operations overview scoped to your permissions",
            },
        ],
    },
    {
        id: "mobile-pos",
        title: "Mobile POS",
        icon: "Tablet",
        defaultVisible: true,
        items: [
            {
                id: "pos-overview",
                title: "POS Overview",
                url: "/mobilepos",
                icon: "BarChart3",
                target: "",
                requiredAnyPermissions: [
                    "MOBILE_POS_DEVICES_VIEW",
                    "MOBILE_POS_USERS_VIEW",
                ],
                defaultVisible: true,
                description: "Mobile POS fleet health and operator metrics",
            },
            {
                id: "pos-units",
                title: "POS Units",
                url: "/mobilepos/devices",
                icon: "Terminal",
                target: "",
                requiredAnyPermissions: ["MOBILE_POS_DEVICES_VIEW"],
                defaultVisible: true,
                description: "Manage Mobile POS devices, IPs, and VNC reachability",
            },
            {
                id: "pos-operators",
                title: "Operators",
                url: "/mobilepos/users",
                icon: "Users",
                target: "",
                requiredAnyPermissions: ["MOBILE_POS_USERS_VIEW"],
                defaultVisible: true,
                description: "Registered Mobile POS operators and tax numbers",
            },
        ],
    },
    {
        id: "infrastructure",
        title: "Infrastructure",
        icon: "Server",
        defaultVisible: true,
        items: [
            {
                id: "infra-overview",
                title: "Infrastructure Overview",
                url: "/infrastructure",
                icon: "BarChart3",
                target: "",
                requiredAnyPermissions: ["HYPERV_VIEW"],
                defaultVisible: true,
                description: "Hyper-V compute capacity, VM status, and OS breakdown",
            },
            {
                id: "hyperv-inventory",
                title: "Hyper-V Inventory",
                url: "/infrastructure/hyperv",
                icon: "Server",
                target: "",
                requiredAnyPermissions: ["HYPERV_VIEW"],
                defaultVisible: true,
                description: "Hyper-V physical hosts and virtual machine inventory",
            },
        ],
    },
    {
        id: "operations",
        title: "Operations",
        icon: "ClipboardList",
        defaultVisible: true,
        items: [
            {
                id: "primopredaja",
                title: "Primopredaja",
                url: "/primopredaja",
                icon: "FileText",
                target: "",
                requiredAnyPermissions: ["PRIMOPREDAJA_VIEW"],
                defaultVisible: true,
                description: "IT equipment handover and return protocol generator",
            },
        ],
    },
    {
        id: "security-status",
        title: "Security & Status",
        icon: "ShieldCheck",
        defaultVisible: true,
        items: [
            {
                id: "security-overview",
                title: "Security Overview",
                url: "/security",
                icon: "ShieldCheck",
                target: "",
                requiredAnyPermissions: [
                    "SECURITY_ADVISORIES_VIEW",
                    "SERVICES_STATUS_VIEW",
                ],
                defaultVisible: true,
                description: "Threat advisories and external service health metrics",
            },
            {
                id: "security-advisories",
                title: "Security Advisories",
                url: "/security/advisories",
                icon: "AlertTriangle",
                target: "",
                requiredAnyPermissions: ["SECURITY_ADVISORIES_VIEW"],
                defaultVisible: true,
                description: "Ubuntu USN notices and CISA KEV / NVD CVE exploits",
            },
            {
                id: "services-status",
                title: "Services Status",
                url: "/status",
                icon: "Activity",
                target: "",
                requiredAnyPermissions: ["SERVICES_STATUS_VIEW"],
                defaultVisible: true,
                description: "Microsoft 365, Azure, Cloudflare, GitHub, and Cloud status",
            },
        ],
    },
    {
        id: "administration",
        title: "Administration",
        icon: "Shield",
        defaultVisible: true,
        items: [
            {
                id: "admin-overview",
                title: "Admin Overview",
                url: "/admin",
                icon: "SlidersHorizontal",
                target: "",
                requiredAnyPermissions: ["ADMIN_LOGS_VIEW"],
                defaultVisible: true,
                description: "Audit analytics, cache cleanup, archival, and backups",
            },
            {
                id: "admin-servers",
                title: "Servers & VMs",
                url: "/infrastructure/hyperv",
                icon: "Server",
                target: "",
                requiredAnyPermissions: ["HYPERV_VIEW", "ADMIN_LOGS_VIEW"],
                defaultVisible: true,
                description: "Manage physical Hyper-V servers and virtual machines (VPS/VMs)",
            },
            {
                id: "admin-logs",
                title: "Audit Logs",
                url: "/admin/logs",
                icon: "ClipboardList",
                target: "",
                requiredAnyPermissions: ["ADMIN_LOGS_VIEW"],
                defaultVisible: true,
                description: "Searchable security and operational audit trail",
            },
            {
                id: "navbar-settings",
                title: "Navbar Settings",
                url: "/settings",
                icon: "Settings",
                target: "",
                defaultVisible: true,
                description: "Customize sidebar categories, links, and external tools",
            },
        ],
    },
    {
        id: "it-tools",
        title: "IT Tools",
        icon: "Boxes",
        defaultVisible: false,
        items: [
            {
                id: "pfsense",
                title: "pfSense Firewall",
                url: "https://pfsense.butanplin.si/",
                icon: "Shield",
                target: "_blank",
                defaultVisible: false,
                description: "Butan Plin perimeter firewall appliance",
            },
            {
                id: "endpoint-central",
                title: "Endpoint Central",
                url: "https://endpointcentral.butanplin.si/",
                icon: "Laptop",
                target: "_blank",
                defaultVisible: false,
                description: "Endpoint management and patching console",
            },
            {
                id: "zabbix",
                title: "Zabbix Monitoring",
                url: "https://zabbix.butanplin.si/",
                icon: "Activity",
                target: "_blank",
                defaultVisible: false,
                description: "Infrastructure and network monitoring system",
            },
            {
                id: "n8n",
                title: "N8N Workflows",
                url: "https://n8n.butanplin.si",
                icon: "Workflow",
                target: "_blank",
                defaultVisible: false,
                description: "Internal automation workflows",
            },
        ],
    },
];

interface ProtectedRouteRule {
    prefix: string;
    requiredAnyPermissions: readonly PagePermission[];
}

export const PROTECTED_ROUTE_RULES: readonly ProtectedRouteRule[] = [
    {
        prefix: "/mobilepos/devices",
        requiredAnyPermissions: ["MOBILE_POS_DEVICES_VIEW"],
    },
    {
        prefix: "/mobilepos/users",
        requiredAnyPermissions: ["MOBILE_POS_USERS_VIEW"],
    },
    {
        prefix: "/mobilepos",
        requiredAnyPermissions: [
            "MOBILE_POS_DEVICES_VIEW",
            "MOBILE_POS_USERS_VIEW",
        ],
    },
    {
        prefix: "/infrastructure",
        requiredAnyPermissions: ["HYPERV_VIEW"],
    },
    {
        prefix: "/primopredaja",
        requiredAnyPermissions: ["PRIMOPREDAJA_VIEW"],
    },
    {
        prefix: "/security/advisories",
        requiredAnyPermissions: ["SECURITY_ADVISORIES_VIEW"],
    },
    {
        prefix: "/security",
        requiredAnyPermissions: [
            "SECURITY_ADVISORIES_VIEW",
            "SERVICES_STATUS_VIEW",
        ],
    },
    {
        prefix: "/status",
        requiredAnyPermissions: ["SERVICES_STATUS_VIEW"],
    },
    {
        prefix: "/admin",
        requiredAnyPermissions: ["ADMIN_LOGS_VIEW"],
    },
];

export function hasAnyGroupsPermission(
    permissions: readonly PagePermission[] | undefined,
    userGroups: readonly string[] | null | undefined
): boolean {
    if (!permissions || permissions.length === 0) {
        return true;
    }
    if (!userGroups || userGroups.length === 0) {
        return false;
    }
    return permissions.some((perm) => hasGroupsPermission(perm, userGroups));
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

const LEGACY_CAL_ROUTE = ["", "cal", "endar"].join("/");

function isRemovedLegacyPath(pathname: string): boolean {
    return (
        pathname === LEGACY_CAL_ROUTE ||
        pathname.startsWith(`${LEGACY_CAL_ROUTE}/`)
    );
}

export function isInternalRouteAuthorized(
    url: string,
    userGroups: readonly string[] | null | undefined
): boolean {
    if (!isSafeNavUrl(url)) {
        return false;
    }
    const pathname = extractInternalPathname(url);
    if (!pathname) {
        return true;
    }
    if (isRemovedLegacyPath(pathname)) {
        return false;
    }
    for (const rule of PROTECTED_ROUTE_RULES) {
        if (
            pathname === rule.prefix ||
            pathname.startsWith(`${rule.prefix}/`)
        ) {
            return hasAnyGroupsPermission(
                rule.requiredAnyPermissions,
                userGroups
            );
        }
    }
    return true;
}

export function buildDefaultNavbarForUser(
    userGroups: readonly string[] | null | undefined
): NavbarConfig {
    const categories: NavCategoryConfig[] = [];

    for (const cat of NAV_CATALOG) {
        if (!cat.defaultVisible) continue;
        const authorizedItems = cat.items
            .filter(
                (item) =>
                    item.defaultVisible &&
                    hasAnyGroupsPermission(
                        item.requiredAnyPermissions,
                        userGroups
                    )
            )
            .map((item) => ({
                id: item.id,
                title: item.title,
                url: item.url,
                icon: item.icon,
                target: item.target,
                hidden: false,
            }));

        if (authorizedItems.length > 0) {
            categories.push({
                id: cat.id,
                title: cat.title,
                icon: cat.icon,
                hidden: false,
                items: authorizedItems,
            });
        }
    }

    return { categories };
}

export function getAuthorizedCatalogForUser(
    userGroups: readonly string[] | null | undefined
): NavCatalogCategory[] {
    const categories: NavCatalogCategory[] = [];

    for (const cat of NAV_CATALOG) {
        const items = cat.items.filter((item) =>
            hasAnyGroupsPermission(item.requiredAnyPermissions, userGroups)
        );
        if (items.length > 0) {
            categories.push({
                ...cat,
                items,
            });
        }
    }

    return categories;
}

export function findUnauthorizedInternalRoutes(
    config: NavbarConfig,
    userGroups: readonly string[] | null | undefined
): { id: string; title: string; url: string }[] {
    const unauthorized: { id: string; title: string; url: string }[] = [];

    for (const cat of config.categories) {
        for (const item of cat.items) {
            if (!isInternalRouteAuthorized(item.url, userGroups)) {
                unauthorized.push({
                    id: item.id,
                    title: item.title,
                    url: item.url,
                });
            }
        }
    }

    return unauthorized;
}

export function sanitizeNavbarForUser(
    config: NavbarConfig,
    userGroups: readonly string[] | null | undefined
): NavbarConfig {
    const categories: NavCategoryConfig[] = [];

    for (const cat of config.categories) {
        const hadItemsOriginally = cat.items.length > 0;
        const sanitizedItems = cat.items.filter((item) => {
            if (item.id === "koledar-odsotnosti" || item.id === "pos-settings") {
                return false;
            }
            if (!isSafeNavUrl(item.url)) {
                return false;
            }
            return isInternalRouteAuthorized(item.url, userGroups);
        });

        if (hadItemsOriginally && sanitizedItems.length === 0) {
            continue;
        }

        categories.push({
            ...cat,
            items: sanitizedItems,
        });
    }

    return { categories };
}

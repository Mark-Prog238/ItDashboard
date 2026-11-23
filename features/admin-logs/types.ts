import { z } from "zod";
import type { AuditStatus } from "@/lib/audit";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidCalendarDate(value: string): boolean {
    if (!ISO_DATE_REGEX.test(value)) {
        return false;
    }
    const [yearStr, monthStr, dayStr] = value.split("-");
    const year = Number(yearStr);
    const month = Number(monthStr);
    const day = Number(dayStr);
    if (
        !Number.isInteger(year) ||
        !Number.isInteger(month) ||
        !Number.isInteger(day) ||
        year < 1970 ||
        year > 2100 ||
        month < 1 ||
        month > 12 ||
        day < 1 ||
        day > 31
    ) {
        return false;
    }
    const d = new Date(Date.UTC(year, month - 1, day));
    return (
        d.getUTCFullYear() === year &&
        d.getUTCMonth() === month - 1 &&
        d.getUTCDate() === day
    );
}

const rawParamSchema = z.object({
    search: z.string().optional(),
    user: z.string().optional(),
    action: z.string().optional(),
    status: z.string().optional(),
    dateFrom: z.string().optional(),
    dateTo: z.string().optional(),
    page: z.string().optional(),
    pageSize: z.string().optional(),
});

export interface ValidatedAuditLogSearchParams {
    search: string;
    user: string;
    action: string;
    status: "all" | AuditStatus;
    dateFrom?: string;
    dateTo?: string;
    page: number;
    pageSize: number;
    warnings: string[];
    invertedDateRange: boolean;
}

const ALLOWED_STATUSES: ReadonlySet<string> = new Set([
    "all",
    "success",
    "failure",
    "denied",
    "error",
]);

const ALLOWED_PAGE_SIZES: ReadonlySet<number> = new Set([10, 25, 50, 100]);

function firstString(value: string | string[] | undefined): string | undefined {
    if (Array.isArray(value)) {
        return value[0];
    }
    return value;
}

export function parseAuditLogSearchParams(
    rawInput: Record<string, string | string[] | undefined>
): ValidatedAuditLogSearchParams {
    const normalizedInput = {
        search: firstString(rawInput.search),
        user: firstString(rawInput.user),
        action: firstString(rawInput.action),
        status: firstString(rawInput.status),
        dateFrom: firstString(rawInput.dateFrom),
        dateTo: firstString(rawInput.dateTo),
        page: firstString(rawInput.page),
        pageSize: firstString(rawInput.pageSize),
    };

    const parsed = rawParamSchema.safeParse(normalizedInput);
    const data = parsed.success ? parsed.data : {};
    const warnings: string[] = [];

    const search = (data.search ?? "").trim().slice(0, 200);
    const user = (data.user ?? "").trim().slice(0, 120);
    const action = (data.action ?? "all").trim().slice(0, 120) || "all";

    const rawStatus = (data.status ?? "all").trim().toLowerCase();
    const status: "all" | AuditStatus = ALLOWED_STATUSES.has(rawStatus)
        ? (rawStatus as "all" | AuditStatus)
        : "all";

    let dateFrom: string | undefined;
    if (data.dateFrom && data.dateFrom.trim() !== "") {
        const candidate = data.dateFrom.trim();
        if (isValidCalendarDate(candidate)) {
            dateFrom = candidate;
        } else {
            warnings.push(
                `Ignored invalid "From" date parameter (${candidate.slice(0, 32)}). Use YYYY-MM-DD.`
            );
        }
    }

    let dateTo: string | undefined;
    if (data.dateTo && data.dateTo.trim() !== "") {
        const candidate = data.dateTo.trim();
        if (isValidCalendarDate(candidate)) {
            dateTo = candidate;
        } else {
            warnings.push(
                `Ignored invalid "To" date parameter (${candidate.slice(0, 32)}). Use YYYY-MM-DD.`
            );
        }
    }

    const invertedDateRange = Boolean(
        dateFrom && dateTo && dateFrom > dateTo
    );
    if (invertedDateRange) {
        warnings.push(
            `Start date (${dateFrom}) is after end date (${dateTo}). No events match an inverted date window.`
        );
    }

    const rawPage = Number(data.page);
    const page =
        Number.isFinite(rawPage) && rawPage >= 1
            ? Math.min(10000, Math.floor(rawPage))
            : 1;

    const rawPageSize = Number(data.pageSize);
    const pageSize = ALLOWED_PAGE_SIZES.has(rawPageSize) ? rawPageSize : 25;

    return {
        search,
        user,
        action,
        status,
        dateFrom,
        dateTo,
        page,
        pageSize,
        warnings,
        invertedDateRange,
    };
}

export interface AuditDailyTrendPoint {
    day: string;
    label: string;
    success: number;
    denied: number;
    failure: number;
    total: number;
    [key: string]: string | number;
}

export interface AuditStatusBreakdownItem {
    status: AuditStatus;
    label: string;
    count: number;
    [key: string]: string | number;
}

export interface AuditActionCountItem {
    action: string;
    count: number;
    [key: string]: string | number;
}

export interface AdminAuditStats {
    totalActive: number;
    totalArchived: number;
    last24hCount: number;
    deniedLast7d: number;
    failureOrErrorLast7d: number;
    successRate: number;
    retentionDays: number;
    dailySeries: AuditDailyTrendPoint[];
    statusBreakdown: AuditStatusBreakdownItem[];
    topActions: AuditActionCountItem[];
}

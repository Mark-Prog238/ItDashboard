"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
    AlertCircle,
    ChevronLeft,
    ChevronRight,
    Copy,
    Eye,
    Filter,
    Loader2,
    RotateCcw,
    Search,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import type { AuditLogRow, AuditStatus } from "@/lib/audit";
import { toast } from "@/components/ui/toast";
import { copyTextWithFallback } from "@/features/actions/actions-copy";
import { useTranslations } from "@/lib/i18n/client";
import type { ValidatedAuditLogSearchParams } from "../types";

interface AuditLogsViewerProps {
    rows: AuditLogRow[];
    total: number;
    page: number;
    pageSize: number;
    distinctActions: string[];
    filters: ValidatedAuditLogSearchParams;
}

const STATUS_BADGE_CLASSES: Record<AuditStatus, string> = {
    success:
        "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
    denied: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25",
    failure:
        "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/25",
    error: "bg-destructive/15 text-destructive border-destructive/25",
};

function formatTimestamp(iso: string): string {
    try {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return iso;
        return d.toISOString().replace("T", " ").slice(0, 19) + " UTC";
    } catch {
        return iso;
    }
}

function buildDiagnosticSummary(details: Record<string, unknown> | null): string {
    if (!details) return "—";
    const parts: string[] = [];
    if (typeof details.reason === "string" && details.reason.trim()) {
        parts.push(details.reason.trim());
    }
    if (typeof details.adCode === "string" && details.adCode.trim()) {
        parts.push(`AD:${details.adCode.trim()}`);
    }
    if (typeof details.permission === "string" && details.permission.trim()) {
        parts.push(details.permission.trim());
    }
    if (typeof details.error === "string" && details.error.trim()) {
        parts.push(details.error.trim().slice(0, 72));
    } else if (
        typeof details.errorMessage === "string" &&
        details.errorMessage.trim()
    ) {
        parts.push(details.errorMessage.trim().slice(0, 72));
    } else if (
        typeof details.ldapMessage === "string" &&
        details.ldapMessage.trim()
    ) {
        parts.push(details.ldapMessage.trim().slice(0, 72));
    }
    if (typeof details.durationMs === "number") {
        parts.push(`${details.durationMs}ms`);
    }
    return parts.length > 0 ? parts.join(" · ") : "—";
}

function extractHighlightChips(
    details: Record<string, unknown> | null,
    t: ReturnType<typeof useTranslations>
): { label: string; value: string }[] {
    if (!details) return [];
    const chips: { label: string; value: string }[] = [];
    if (typeof details.reason === "string" && details.reason.trim()) {
        chips.push({ label: t("auditLogs.summaryReason"), value: details.reason });
    }
    if (typeof details.adCode === "string" && details.adCode.trim()) {
        const desc =
            typeof details.adCodeDescription === "string" &&
            details.adCodeDescription
                ? ` (${details.adCodeDescription})`
                : "";
        chips.push({
            label: t("auditLogs.summaryAdCode"),
            value: `${details.adCode}${desc}`,
        });
    }
    if (typeof details.error === "string" && details.error.trim()) {
        chips.push({ label: t("auditLogs.summaryError"), value: details.error });
    } else if (
        typeof details.errorMessage === "string" &&
        details.errorMessage.trim()
    ) {
        chips.push({
            label: t("auditLogs.summaryError"),
            value: details.errorMessage,
        });
    }
    if (typeof details.permission === "string" && details.permission.trim()) {
        chips.push({
            label: t("auditLogs.summaryPermission"),
            value: details.permission,
        });
    }
    if (typeof details.durationMs === "number") {
        chips.push({
            label: t("auditLogs.summaryDuration"),
            value: `${details.durationMs} ms`,
        });
    }
    if (typeof details.userAgent === "string" && details.userAgent.trim()) {
        chips.push({
            label: t("auditLogs.summaryUserAgent"),
            value: details.userAgent.slice(0, 90),
        });
    }
    return chips;
}

export function AuditLogsViewer({
    rows,
    total,
    page,
    pageSize,
    distinctActions,
    filters,
}: AuditLogsViewerProps) {
    const t = useTranslations();
    const router = useRouter();
    const pathname = usePathname();
    const [isPending, startTransition] = useTransition();

    const filtersKey = `${filters.search}|${filters.user}|${filters.action || "all"}|${filters.status || "all"}|${filters.dateFrom ?? ""}|${filters.dateTo ?? ""}`;
    const [prevFiltersKey, setPrevFiltersKey] = useState(filtersKey);
    const [search, setSearch] = useState(filters.search);
    const [user, setUser] = useState(filters.user);
    const [action, setAction] = useState(filters.action || "all");
    const [status, setStatus] = useState<string>(filters.status || "all");
    const [dateFrom, setDateFrom] = useState(filters.dateFrom ?? "");
    const [dateTo, setDateTo] = useState(filters.dateTo ?? "");
    const [selectedRow, setSelectedRow] = useState<AuditLogRow | null>(null);

    if (prevFiltersKey !== filtersKey) {
        setPrevFiltersKey(filtersKey);
        setSearch(filters.search);
        setUser(filters.user);
        setAction(filters.action || "all");
        setStatus(filters.status || "all");
        setDateFrom(filters.dateFrom ?? "");
        setDateTo(filters.dateTo ?? "");
    }

    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const startItem = total === 0 ? 0 : (page - 1) * pageSize + 1;
    const endItem = Math.min(total, page * pageSize);

    const pushQuery = (
        overrides: {
            search?: string;
            user?: string;
            action?: string;
            status?: string;
            dateFrom?: string;
            dateTo?: string;
            page?: number;
            pageSize?: number;
        },
        source: "form" | "committed" = "form"
    ) => {
        const params = new URLSearchParams();

        const baseSearch = source === "committed" ? filters.search : search;
        const baseUser = source === "committed" ? filters.user : user;
        const baseAction =
            source === "committed" ? filters.action || "all" : action;
        const baseStatus =
            source === "committed" ? filters.status || "all" : status;
        const baseDateFrom =
            source === "committed" ? filters.dateFrom ?? "" : dateFrom;
        const baseDateTo =
            source === "committed" ? filters.dateTo ?? "" : dateTo;

        const nextSearch = (overrides.search ?? baseSearch).trim();
        const nextUser = (overrides.user ?? baseUser).trim();
        const nextAction = overrides.action ?? baseAction;
        const nextStatus = overrides.status ?? baseStatus;
        const nextDateFrom = (overrides.dateFrom ?? baseDateFrom).trim();
        const nextDateTo = (overrides.dateTo ?? baseDateTo).trim();
        const nextPage = overrides.page ?? 1;
        const nextPageSize = overrides.pageSize ?? pageSize;

        if (nextSearch) params.set("search", nextSearch);
        if (nextUser) params.set("user", nextUser);
        if (nextAction && nextAction !== "all") params.set("action", nextAction);
        if (nextStatus && nextStatus !== "all") params.set("status", nextStatus);
        if (nextDateFrom) params.set("dateFrom", nextDateFrom);
        if (nextDateTo) params.set("dateTo", nextDateTo);
        if (nextPage > 1) params.set("page", String(nextPage));
        if (nextPageSize !== 25) params.set("pageSize", String(nextPageSize));

        const qs = params.toString();
        startTransition(() => {
            router.push(qs ? `${pathname}?${qs}` : pathname);
        });
    };

    const handleApplyFilters = (e: React.FormEvent) => {
        e.preventDefault();
        pushQuery({ page: 1 }, "form");
    };

    const handleResetFilters = () => {
        setSearch("");
        setUser("");
        setAction("all");
        setStatus("all");
        setDateFrom("");
        setDateTo("");
        startTransition(() => {
            router.push(pathname);
        });
    };

    const statusLabelMap: Record<string, string> = {
        all: t("auditLogs.statusAll"),
        success: t("auditLogs.statuses.success"),
        denied: t("auditLogs.statuses.denied"),
        failure: t("auditLogs.statuses.failure"),
        error: t("auditLogs.statuses.error"),
    };

    const selectedActionLabel = action === "all" ? t("common.all") : action;
    const selectedStatusLabel = statusLabelMap[status] ?? t("auditLogs.statusAll");

    const localizedWarnings = filters.warnings.map((w) => {
        if (w.includes('"From"') || w.includes("dateFrom"))
            return t("auditLogs.warnings.invalidDateFrom");
        if (w.includes('"To"') || w.includes("dateTo"))
            return t("auditLogs.warnings.invalidDateTo");
        if (w.includes("status")) return t("auditLogs.warnings.invalidStatus");
        if (
            w.includes("after end date") ||
            w.includes("inverted") ||
            w.includes("swapped") ||
            w.includes("before")
        )
            return t("auditLogs.warnings.swappedDates");
        return w;
    });

    const detailChips = selectedRow
        ? extractHighlightChips(selectedRow.details, t)
        : [];

    return (
        <div className="space-y-4">
            {localizedWarnings.length > 0 && (
                <Alert>
                    <AlertCircle aria-hidden="true" className="size-4" />
                    <AlertTitle>{t("auditLogs.filterNoticeTitle")}</AlertTitle>
                    <AlertDescription>
                        {localizedWarnings.join(" ")}
                    </AlertDescription>
                </Alert>
            )}

            {/* Filter Toolbar Card */}
            <Card>
                <CardHeader className="border-b pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <Filter
                                aria-hidden="true"
                                className="size-4 text-primary"
                            />
                            <CardTitle className="text-sm">
                                {t("auditLogs.filtersTitle")}
                            </CardTitle>
                        </div>
                        <CardDescription className="text-xs tabular-nums">
                            {t("auditLogs.showingRange", {
                                start: startItem,
                                end: endItem,
                                total,
                            })}
                        </CardDescription>
                    </div>
                </CardHeader>
                <CardContent className="pt-4">
                    <form onSubmit={handleApplyFilters} className="space-y-4">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                            <div className="space-y-1.5 xl:col-span-2">
                                <Label htmlFor="audit-search">
                                    {t("auditLogs.searchLabel")}
                                </Label>
                                <div className="relative">
                                    <Search
                                        aria-hidden="true"
                                        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground"
                                    />
                                    <Input
                                        id="audit-search"
                                        value={search}
                                        onChange={(e) =>
                                            setSearch(e.target.value)
                                        }
                                        placeholder={t(
                                            "auditLogs.searchPlaceholder"
                                        )}
                                        className="pl-8"
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="audit-user">
                                    {t("auditLogs.userLabel")}
                                </Label>
                                <Input
                                    id="audit-user"
                                    value={user}
                                    onChange={(e) => setUser(e.target.value)}
                                    placeholder={t("auditLogs.userPlaceholder")}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="audit-action-select">
                                    {t("auditLogs.actionLabel")}
                                </Label>
                                <Select
                                    value={action}
                                    onValueChange={(val) => {
                                        if (val) setAction(val);
                                    }}
                                >
                                    <SelectTrigger
                                        id="audit-action-select"
                                        className="w-full"
                                    >
                                        <SelectValue>
                                            {selectedActionLabel}
                                        </SelectValue>
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">
                                            {t("common.all")}
                                        </SelectItem>
                                        {distinctActions.map((act) => (
                                            <SelectItem key={act} value={act}>
                                                {act}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="audit-status-select">
                                    {t("auditLogs.statusLabel")}
                                </Label>
                                <Select
                                    value={status}
                                    onValueChange={(val) => {
                                        if (val) setStatus(val);
                                    }}
                                >
                                    <SelectTrigger
                                        id="audit-status-select"
                                        className="w-full"
                                    >
                                        <SelectValue>
                                            {selectedStatusLabel}
                                        </SelectValue>
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">
                                            {t("auditLogs.statusAll")}
                                        </SelectItem>
                                        <SelectItem value="success">
                                            {t("auditLogs.statuses.success")}
                                        </SelectItem>
                                        <SelectItem value="denied">
                                            {t("auditLogs.statuses.denied")}
                                        </SelectItem>
                                        <SelectItem value="failure">
                                            {t("auditLogs.statuses.failure")}
                                        </SelectItem>
                                        <SelectItem value="error">
                                            {t("auditLogs.statuses.error")}
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                <div className="space-y-1.5">
                                    <Label htmlFor="audit-date-from">
                                        {t("auditLogs.dateFromLabel")}
                                    </Label>
                                    <Input
                                        id="audit-date-from"
                                        type="date"
                                        value={dateFrom}
                                        onChange={(e) =>
                                            setDateFrom(e.target.value)
                                        }
                                        className="tabular-nums"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="audit-date-to">
                                        {t("auditLogs.dateToLabel")}
                                    </Label>
                                    <Input
                                        id="audit-date-to"
                                        type="date"
                                        value={dateTo}
                                        onChange={(e) =>
                                            setDateTo(e.target.value)
                                        }
                                        className="tabular-nums"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleResetFilters}
                                disabled={isPending}
                            >
                                <RotateCcw aria-hidden="true" />
                                {t("auditLogs.resetBtn")}
                            </Button>
                            <Button
                                type="submit"
                                size="sm"
                                disabled={isPending}
                            >
                                {isPending ? (
                                    <Loader2
                                        aria-hidden="true"
                                        className="animate-spin"
                                    />
                                ) : (
                                    <Search aria-hidden="true" />
                                )}
                                {t("auditLogs.applyBtn")}
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>

            {/* Audit Logs Table Card */}
            <Card>
                <CardContent className="p-0">
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-44">
                                        {t("auditLogs.colTimestamp")}
                                    </TableHead>
                                    <TableHead className="w-28">
                                        {t("auditLogs.colStatus")}
                                    </TableHead>
                                    <TableHead>{t("auditLogs.colActor")}</TableHead>
                                    <TableHead>{t("auditLogs.colAction")}</TableHead>
                                    <TableHead>
                                        {t("auditLogs.colResource")}
                                    </TableHead>
                                    <TableHead>
                                        {t("auditLogs.colSummary")}
                                    </TableHead>
                                    <TableHead className="w-32">
                                        {t("auditLogs.colIp")}
                                    </TableHead>
                                    <TableHead className="w-24 text-right">
                                        {t("auditLogs.colDetails")}
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                <AnimatePresence initial={false}>
                                    {rows.length === 0 ? (
                                        <TableRow key="empty-audit-row">
                                            <TableCell
                                                colSpan={8}
                                                className="py-10 text-center text-sm text-muted-foreground"
                                            >
                                                {t("auditLogs.emptyState")}
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        rows.map((row) => (
                                            <motion.tr
                                                key={row.id}
                                                initial={{ opacity: 0 }}
                                                animate={{ opacity: 1 }}
                                                exit={{ opacity: 0 }}
                                                transition={{ duration: 0.16 }}
                                                className="border-b transition-colors hover:bg-muted/50"
                                            >
                                                <TableCell className="font-mono text-xs tabular-nums text-muted-foreground">
                                                    {formatTimestamp(
                                                        row.createdAt
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    <span
                                                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${
                                                            STATUS_BADGE_CLASSES[
                                                                row.status
                                                            ] ??
                                                            "bg-muted text-muted-foreground"
                                                        }`}
                                                    >
                                                        {statusLabelMap[
                                                            row.status
                                                        ] ?? row.status}
                                                    </span>
                                                </TableCell>
                                                <TableCell className="max-w-52 truncate text-xs">
                                                    <div className="truncate font-medium">
                                                        {row.userEmail ??
                                                            t(
                                                                "auditLogs.systemActor"
                                                            )}
                                                    </div>
                                                    {row.userId && (
                                                        <div className="truncate font-mono text-[11px] text-muted-foreground">
                                                            {row.userId}
                                                        </div>
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                                                        {row.action}
                                                    </code>
                                                </TableCell>
                                                <TableCell className="max-w-44 truncate text-xs">
                                                    <span className="font-medium">
                                                        {row.resourceType}
                                                    </span>
                                                    {row.resourceId && (
                                                        <span className="ml-1 font-mono text-muted-foreground">
                                                            #{row.resourceId}
                                                        </span>
                                                    )}
                                                </TableCell>
                                                <TableCell className="max-w-64 truncate font-mono text-[11px] text-muted-foreground">
                                                    {buildDiagnosticSummary(
                                                        row.details
                                                    )}
                                                </TableCell>
                                                <TableCell className="font-mono text-xs tabular-nums text-muted-foreground">
                                                    {row.ipAddress ?? "—"}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="sm"
                                                        aria-label={`${t("auditLogs.inspectBtn")} #${row.id}`}
                                                        onClick={() =>
                                                            setSelectedRow(row)
                                                        }
                                                    >
                                                        <Eye aria-hidden="true" />
                                                        {t(
                                                            "auditLogs.inspectBtn"
                                                        )}
                                                    </Button>
                                                </TableCell>
                                            </motion.tr>
                                        ))
                                    )}
                                </AnimatePresence>
                            </TableBody>
                        </Table>
                    </div>

                    {/* Pagination Footer */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-xs text-muted-foreground">
                        <div className="tabular-nums">
                            {t("auditLogs.showingRange", {
                                start: startItem,
                                end: endItem,
                                total,
                            })}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <div className="flex items-center gap-1.5">
                                <span>{t("common.rowsPerPage")}:</span>
                                <Select
                                    value={String(pageSize)}
                                    onValueChange={(val) => {
                                        const nextSize = Number(val);
                                        if (Number.isFinite(nextSize)) {
                                            pushQuery(
                                                {
                                                    page: 1,
                                                    pageSize: nextSize,
                                                },
                                                "committed"
                                            );
                                        }
                                    }}
                                >
                                    <SelectTrigger
                                        aria-label={t("common.rowsPerPage")}
                                        className="h-8 w-20"
                                    >
                                        <SelectValue>
                                            {String(pageSize)}
                                        </SelectValue>
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="10">10</SelectItem>
                                        <SelectItem value="25">25</SelectItem>
                                        <SelectItem value="50">50</SelectItem>
                                        <SelectItem value="100">100</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <span className="tabular-nums">
                                {t("common.pageOf", {
                                    current: page,
                                    total: totalPages,
                                })}
                            </span>

                            <div className="flex items-center gap-1">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="icon-sm"
                                    aria-label={t("common.previousPage")}
                                    disabled={page <= 1 || isPending}
                                    onClick={() =>
                                        pushQuery(
                                            { page: Math.max(1, page - 1) },
                                            "committed"
                                        )
                                    }
                                >
                                    <ChevronLeft aria-hidden="true" />
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="icon-sm"
                                    aria-label={t("common.nextPage")}
                                    disabled={page >= totalPages || isPending}
                                    onClick={() =>
                                        pushQuery(
                                            {
                                                page: Math.min(
                                                    totalPages,
                                                    page + 1
                                                ),
                                            },
                                            "committed"
                                        )
                                    }
                                >
                                    <ChevronRight aria-hidden="true" />
                                </Button>
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Escaped JSON Details Dialog (Zero dangerouslySetInnerHTML) */}
            <Dialog
                open={selectedRow !== null}
                onOpenChange={(open) => !open && setSelectedRow(null)}
            >
                <DialogContent className="sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>
                            {t("auditLogs.dialogTitle")} #{selectedRow?.id}
                        </DialogTitle>
                        <DialogDescription>
                            {selectedRow
                                ? `${selectedRow.action} · ${selectedRow.resourceType} (${formatTimestamp(selectedRow.createdAt)})`
                                : t("auditLogs.dialogDesc")}
                        </DialogDescription>
                    </DialogHeader>

                    {selectedRow && (
                        <div className="min-w-0 space-y-3 text-xs">
                            <div className="grid grid-cols-1 gap-2 rounded-lg border bg-muted/30 p-3 sm:grid-cols-2">
                                <div className="min-w-0 break-words">
                                    <span className="text-muted-foreground">
                                        {t("auditLogs.detailActor")}:
                                    </span>{" "}
                                    <span className="font-medium">
                                        {selectedRow.userEmail ??
                                            t("auditLogs.systemActor")}
                                    </span>
                                </div>
                                <div className="min-w-0 break-words">
                                    <span className="text-muted-foreground">
                                        {t("auditLogs.detailStatus")}:
                                    </span>{" "}
                                    <span className="font-medium">
                                        {statusLabelMap[selectedRow.status] ??
                                            selectedRow.status}
                                    </span>
                                </div>
                                <div className="min-w-0 break-words">
                                    <span className="text-muted-foreground">
                                        {t("auditLogs.detailResource")}:
                                    </span>{" "}
                                    <span className="font-mono">
                                        {selectedRow.resourceType}
                                        {selectedRow.resourceId
                                            ? ` #${selectedRow.resourceId}`
                                            : ""}
                                    </span>
                                </div>
                                <div className="min-w-0 break-words">
                                    <span className="text-muted-foreground">
                                        {t("auditLogs.detailIp")}:
                                    </span>{" "}
                                    <span className="font-mono tabular-nums">
                                        {selectedRow.ipAddress ?? "—"}
                                    </span>
                                </div>
                            </div>

                            {detailChips.length > 0 && (
                                <div className="flex min-w-0 flex-wrap gap-1.5">
                                    {detailChips.map((chip) => (
                                        <span
                                            key={chip.label}
                                            className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-md border bg-muted/40 px-2 py-1 text-[11px]"
                                        >
                                            <span className="shrink-0 font-medium text-muted-foreground">
                                                {chip.label}:
                                            </span>
                                            <span className="min-w-0 truncate font-mono text-foreground">
                                                {chip.value}
                                            </span>
                                        </span>
                                    ))}
                                </div>
                            )}

                            <div className="min-w-0 space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                    <Label>{t("auditLogs.detailPayload")}</Label>
                                    {selectedRow.details && (
                                        <Button
                                            type="button"
                                            size="xs"
                                            variant="outline"
                                            onClick={async () => {
                                                const ok =
                                                    await copyTextWithFallback(
                                                        JSON.stringify(
                                                            selectedRow.details,
                                                            null,
                                                            2
                                                        )
                                                    );
                                                toast.add({
                                                    title: ok
                                                        ? t("common.copySuccess")
                                                        : t("common.copyFailed"),
                                                    type: ok
                                                        ? "success"
                                                        : "error",
                                                });
                                            }}
                                        >
                                            <Copy aria-hidden="true" />
                                            {t("auditLogs.copyJsonBtn")}
                                        </Button>
                                    )}
                                </div>
                                <pre className="max-h-72 w-full max-w-full overflow-auto whitespace-pre-wrap break-words rounded-lg border bg-muted/40 p-3 font-mono text-xs leading-relaxed">
                                    {selectedRow.details
                                        ? JSON.stringify(
                                              selectedRow.details,
                                              null,
                                              2
                                          )
                                        : t("auditLogs.noExtraDetails")}
                                </pre>
                            </div>
                        </div>
                    )}

                    <DialogFooter>
                        <DialogClose
                            render={
                                <Button type="button" variant="outline">
                                    {t("common.close")}
                                </Button>
                            }
                        />
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

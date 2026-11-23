"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
    AlertCircle,
    ChevronLeft,
    ChevronRight,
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

const STATUS_LABELS: Record<string, string> = {
    all: "All statuses",
    success: "Success",
    denied: "Denied",
    failure: "Failure",
    error: "Error",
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

export function AuditLogsViewer({
    rows,
    total,
    page,
    pageSize,
    distinctActions,
    filters,
}: AuditLogsViewerProps) {
    const router = useRouter();
    const pathname = usePathname();
    const [isPending, startTransition] = useTransition();

    const [search, setSearch] = useState(filters.search);
    const [user, setUser] = useState(filters.user);
    const [action, setAction] = useState(filters.action || "all");
    const [status, setStatus] = useState<string>(filters.status || "all");
    const [dateFrom, setDateFrom] = useState(filters.dateFrom ?? "");
    const [dateTo, setDateTo] = useState(filters.dateTo ?? "");
    const [selectedRow, setSelectedRow] = useState<AuditLogRow | null>(null);

    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const startItem = total === 0 ? 0 : (page - 1) * pageSize + 1;
    const endItem = Math.min(total, page * pageSize);

    const pushQuery = (overrides: {
        search?: string;
        user?: string;
        action?: string;
        status?: string;
        dateFrom?: string;
        dateTo?: string;
        page?: number;
        pageSize?: number;
    }) => {
        const params = new URLSearchParams();

        const nextSearch = (overrides.search ?? search).trim();
        const nextUser = (overrides.user ?? user).trim();
        const nextAction = overrides.action ?? action;
        const nextStatus = overrides.status ?? status;
        const nextDateFrom = (overrides.dateFrom ?? dateFrom).trim();
        const nextDateTo = (overrides.dateTo ?? dateTo).trim();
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
        pushQuery({ page: 1 });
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

    const selectedActionLabel =
        action === "all" ? "All actions" : action;
    const selectedStatusLabel =
        STATUS_LABELS[status] ?? "All statuses";

    return (
        <div className="space-y-4">
            {filters.warnings.length > 0 && (
                <Alert>
                    <AlertCircle aria-hidden="true" className="size-4" />
                    <AlertTitle>Filter notice</AlertTitle>
                    <AlertDescription>
                        {filters.warnings.join(" ")}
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
                                Search &amp; Filter Audit Trail
                            </CardTitle>
                        </div>
                        <CardDescription className="text-xs tabular-nums">
                            {total} matching event{total === 1 ? "" : "s"}
                        </CardDescription>
                    </div>
                </CardHeader>
                <CardContent className="pt-4">
                    <form onSubmit={handleApplyFilters} className="space-y-4">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                            <div className="space-y-1.5 xl:col-span-2">
                                <Label htmlFor="audit-search">
                                    Keyword Search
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
                                        placeholder="Action, email, resource, IP, details..."
                                        className="pl-8"
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="audit-user">
                                    User Email / ID
                                </Label>
                                <Input
                                    id="audit-user"
                                    value={user}
                                    onChange={(e) => setUser(e.target.value)}
                                    placeholder="e.g. admin@butanplin.si"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="audit-action-select">
                                    Action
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
                                            All actions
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
                                    Status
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
                                            All statuses
                                        </SelectItem>
                                        <SelectItem value="success">
                                            Success
                                        </SelectItem>
                                        <SelectItem value="denied">
                                            Denied
                                        </SelectItem>
                                        <SelectItem value="failure">
                                            Failure
                                        </SelectItem>
                                        <SelectItem value="error">
                                            Error
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                <div className="space-y-1.5">
                                    <Label htmlFor="audit-date-from">From</Label>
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
                                    <Label htmlFor="audit-date-to">To</Label>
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
                                Reset Filters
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
                                Apply Filters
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
                                        Timestamp (UTC)
                                    </TableHead>
                                    <TableHead className="w-28">
                                        Status
                                    </TableHead>
                                    <TableHead>Actor</TableHead>
                                    <TableHead>Action</TableHead>
                                    <TableHead>Resource</TableHead>
                                    <TableHead className="w-32">
                                        IP Address
                                    </TableHead>
                                    <TableHead className="w-24 text-right">
                                        Details
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                <AnimatePresence initial={false}>
                                    {rows.length === 0 ? (
                                        <TableRow>
                                            <TableCell
                                                colSpan={7}
                                                className="py-10 text-center text-sm text-muted-foreground"
                                            >
                                                No audit log events match the
                                                selected filters.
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
                                                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium capitalize ${
                                                            STATUS_BADGE_CLASSES[
                                                                row.status
                                                            ] ??
                                                            "bg-muted text-muted-foreground"
                                                        }`}
                                                    >
                                                        {row.status}
                                                    </span>
                                                </TableCell>
                                                <TableCell className="max-w-52 truncate text-xs">
                                                    <div className="truncate font-medium">
                                                        {row.userEmail ??
                                                            "System / Anonymous"}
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
                                                <TableCell className="max-w-48 truncate text-xs">
                                                    <span className="font-medium">
                                                        {row.resourceType}
                                                    </span>
                                                    {row.resourceId && (
                                                        <span className="ml-1 font-mono text-muted-foreground">
                                                            #{row.resourceId}
                                                        </span>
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
                                                        aria-label={`Inspect details for audit event ${row.id}`}
                                                        onClick={() =>
                                                            setSelectedRow(row)
                                                        }
                                                    >
                                                        <Eye aria-hidden="true" />
                                                        Inspect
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
                            Showing{" "}
                            <span className="font-medium text-foreground">
                                {startItem}
                            </span>
                            –
                            <span className="font-medium text-foreground">
                                {endItem}
                            </span>{" "}
                            of{" "}
                            <span className="font-medium text-foreground">
                                {total}
                            </span>{" "}
                            events
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <div className="flex items-center gap-1.5">
                                <span>Rows:</span>
                                <Select
                                    value={String(pageSize)}
                                    onValueChange={(val) => {
                                        const nextSize = Number(val);
                                        if (Number.isFinite(nextSize)) {
                                            pushQuery({
                                                page: 1,
                                                pageSize: nextSize,
                                            });
                                        }
                                    }}
                                >
                                    <SelectTrigger
                                        aria-label="Rows per page"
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
                                Page {page} of {totalPages}
                            </span>

                            <div className="flex items-center gap-1">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="icon-sm"
                                    aria-label="Previous page"
                                    disabled={page <= 1 || isPending}
                                    onClick={() =>
                                        pushQuery({ page: Math.max(1, page - 1) })
                                    }
                                >
                                    <ChevronLeft aria-hidden="true" />
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="icon-sm"
                                    aria-label="Next page"
                                    disabled={page >= totalPages || isPending}
                                    onClick={() =>
                                        pushQuery({
                                            page: Math.min(totalPages, page + 1),
                                        })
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
                <DialogContent className="sm:max-w-xl">
                    <DialogHeader>
                        <DialogTitle>
                            Audit Event #{selectedRow?.id}
                        </DialogTitle>
                        <DialogDescription>
                            {selectedRow
                                ? `${selectedRow.action} on ${selectedRow.resourceType} (${formatTimestamp(selectedRow.createdAt)})`
                                : "Event metadata and structured payload"}
                        </DialogDescription>
                    </DialogHeader>

                    {selectedRow && (
                        <div className="space-y-3 text-xs">
                            <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/30 p-3">
                                <div>
                                    <span className="text-muted-foreground">
                                        Actor:
                                    </span>{" "}
                                    <span className="font-medium">
                                        {selectedRow.userEmail ?? "Anonymous"}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-muted-foreground">
                                        Status:
                                    </span>{" "}
                                    <span className="font-medium capitalize">
                                        {selectedRow.status}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-muted-foreground">
                                        Resource ID:
                                    </span>{" "}
                                    <span className="font-mono">
                                        {selectedRow.resourceId ?? "—"}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-muted-foreground">
                                        IP Address:
                                    </span>{" "}
                                    <span className="font-mono tabular-nums">
                                        {selectedRow.ipAddress ?? "—"}
                                    </span>
                                </div>
                            </div>

                            <div className="space-y-1">
                                <Label>Structured Details (JSONB)</Label>
                                <pre className="max-h-72 overflow-auto rounded-lg border bg-muted/40 p-3 font-mono text-xs leading-relaxed">
                                    {selectedRow.details
                                        ? JSON.stringify(
                                              selectedRow.details,
                                              null,
                                              2
                                          )
                                        : "No extra details recorded for this event."}
                                </pre>
                            </div>
                        </div>
                    )}

                    <DialogFooter>
                        <DialogClose
                            render={
                                <Button type="button" variant="outline">
                                    Close
                                </Button>
                            }
                        />
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

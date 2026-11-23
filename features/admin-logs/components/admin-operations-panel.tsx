"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
    Archive,
    Database,
    Download,
    FileJson,
    Loader2,
    RefreshCw,
    Sparkles,
} from "lucide-react";
import { motion } from "motion/react";
import { Button } from "@/components/ui/button";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { CACHE_TAG_GROUPS } from "@/lib/cache-tags";
import {
    exportAuditArchiveNdjsonAction,
    exportDashboardBackupJsonAction,
    refreshDashboardCacheAction,
    runAuditArchiveAction,
} from "../actions/admin-actions";

interface AdminOperationsPanelProps {
    defaultRetentionDays: number;
    totalArchived: number;
}

function triggerBrowserDownload(
    filename: string,
    content: string,
    mimeType: string
) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
}

export function AdminOperationsPanel({
    defaultRetentionDays,
    totalArchived,
}: AdminOperationsPanelProps) {
    const router = useRouter();
    const [isPending, startTransition] = useTransition();

    const [selectedCacheTarget, setSelectedCacheTarget] =
        useState<string>("all");
    const [retentionDays, setRetentionDays] = useState<string>(
        String(defaultRetentionDays)
    );
    const [lastOperationSummary, setLastOperationSummary] = useState<
        string | null
    >(null);

    const cacheTargetLabel =
        selectedCacheTarget === "all"
            ? "All Dashboard Caches"
            : (CACHE_TAG_GROUPS.find((g) => g.id === selectedCacheTarget)
                  ?.label ?? selectedCacheTarget);

    const handleCacheCleanup = (targetOverride?: string) => {
        const target = targetOverride ?? selectedCacheTarget;
        startTransition(async () => {
            const res = await refreshDashboardCacheAction(target);
            if (!res.ok) {
                toast.add({
                    title: "Cache cleanup failed",
                    description: res.error,
                    type: "error",
                });
                return;
            }
            const summary = `Invalidated ${res.invalidatedTags.length} cache tag(s) (${res.target}) and cleared ${res.clearedMemoryEntries} in-memory TTL entries.`;
            setLastOperationSummary(summary);
            toast.add({
                title: "Cache refreshed",
                description: summary,
                type: "success",
            });
            router.refresh();
        });
    };

    const handleArchiveLogs = (dryRun: boolean) => {
        const parsedDays = Number(retentionDays);
        const safeDays =
            Number.isFinite(parsedDays) && parsedDays >= 1
                ? Math.min(3650, Math.floor(parsedDays))
                : defaultRetentionDays;

        startTransition(async () => {
            const res = await runAuditArchiveAction({
                retentionDays: safeDays,
                dryRun,
            });
            if (!res.ok) {
                toast.add({
                    title: "Audit archival failed",
                    description: res.error,
                    type: "error",
                });
                return;
            }

            const { result } = res;
            const summary = result.dryRun
                ? `Dry-run: ${result.candidateCount} log record(s) older than ${result.retentionDays}d (cutoff ${result.cutoffIso.slice(0, 10)}) are eligible for archival.`
                : `Archived ${result.archivedCount} of ${result.candidateCount} eligible log record(s) older than ${result.retentionDays}d.`;

            setLastOperationSummary(summary);
            toast.add({
                title: result.dryRun
                    ? "Audit archive dry-run complete"
                    : "Audit logs archived",
                description: summary,
                type: "success",
            });
            router.refresh();
        });
    };

    const handleExportNdjson = () => {
        startTransition(async () => {
            const res = await exportAuditArchiveNdjsonAction(true);
            if (!res.ok) {
                toast.add({
                    title: "NDJSON export failed",
                    description: res.error,
                    type: "error",
                });
                return;
            }
            triggerBrowserDownload(res.filename, res.content, res.mimeType);
            const summary = `Exported ${res.recordCount} audit record(s) to ${res.filename}.`;
            setLastOperationSummary(summary);
            toast.add({
                title: "Audit NDJSON exported",
                description: summary,
                type: "success",
            });
        });
    };

    const handleExportBackupJson = () => {
        startTransition(async () => {
            const res = await exportDashboardBackupJsonAction();
            if (!res.ok) {
                toast.add({
                    title: "Backup export failed",
                    description: res.error,
                    type: "error",
                });
                return;
            }
            triggerBrowserDownload(res.filename, res.content, res.mimeType);
            const summary = `Downloaded read-only JSON snapshot (${res.recordCount} total rows across audit_logs, user_navbar_config, hyperv_hosts, hyperv_vms).`;
            setLastOperationSummary(summary);
            toast.add({
                title: "Dashboard JSON backup exported",
                description: summary,
                type: "success",
            });
        });
    };

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {/* 1. Cache Cleanup & Refresh */}
                <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25 }}
                >
                    <Card className="h-full">
                        <CardHeader className="border-b">
                            <div className="flex items-center gap-2">
                                <span
                                    aria-hidden="true"
                                    className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary"
                                >
                                    <RefreshCw className="size-4" />
                                </span>
                                <div>
                                    <CardTitle className="text-sm">
                                        Cache Cleanup &amp; Refresh
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        Invalidate Next.js cache tags &amp;
                                        bounded TTL stores
                                    </CardDescription>
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-3 pt-4">
                            <div className="space-y-1.5">
                                <Label htmlFor="admin-cache-target">
                                    Cache Domain
                                </Label>
                                <Select
                                    value={selectedCacheTarget}
                                    onValueChange={(val) => {
                                        if (val) setSelectedCacheTarget(val);
                                    }}
                                >
                                    <SelectTrigger
                                        id="admin-cache-target"
                                        className="w-full"
                                    >
                                        <SelectValue>
                                            {cacheTargetLabel}
                                        </SelectValue>
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">
                                            All Dashboard Caches
                                        </SelectItem>
                                        {CACHE_TAG_GROUPS.map((g) => (
                                            <SelectItem key={g.id} value={g.id}>
                                                {g.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-1">
                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={isPending}
                                    onClick={() => handleCacheCleanup()}
                                >
                                    {isPending ? (
                                        <Loader2
                                            aria-hidden="true"
                                            className="animate-spin"
                                        />
                                    ) : (
                                        <RefreshCw aria-hidden="true" />
                                    )}
                                    Refresh Selected
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={isPending}
                                    onClick={() => handleCacheCleanup("all")}
                                >
                                    <Sparkles aria-hidden="true" />
                                    Flush All Caches
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </motion.div>

                {/* 2. Audit Log Archival */}
                <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: 0.05 }}
                >
                    <Card className="h-full">
                        <CardHeader className="border-b">
                            <div className="flex items-center gap-2">
                                <span
                                    aria-hidden="true"
                                    className="flex size-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400"
                                >
                                    <Archive className="size-4" />
                                </span>
                                <div>
                                    <CardTitle className="text-sm">
                                        Audit Log Archival
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        Move aged logs to{" "}
                                        <code className="font-mono text-[11px]">
                                            audit_logs_archive
                                        </code>{" "}
                                        ({totalArchived} archived)
                                    </CardDescription>
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-3 pt-4">
                            <div className="space-y-1.5">
                                <Label htmlFor="admin-retention-days">
                                    Retention Window (days)
                                </Label>
                                <Input
                                    id="admin-retention-days"
                                    type="number"
                                    min={1}
                                    max={3650}
                                    value={retentionDays}
                                    onChange={(e) =>
                                        setRetentionDays(e.target.value)
                                    }
                                    className="tabular-nums"
                                />
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-1">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={isPending}
                                    onClick={() => handleArchiveLogs(true)}
                                >
                                    Preview (Dry-Run)
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={isPending}
                                    onClick={() => handleArchiveLogs(false)}
                                >
                                    <Archive aria-hidden="true" />
                                    Archive Aged Logs
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </motion.div>

                {/* 3. Read-Only Backup & NDJSON Export */}
                <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: 0.1 }}
                >
                    <Card className="h-full">
                        <CardHeader className="border-b">
                            <div className="flex items-center gap-2">
                                <span
                                    aria-hidden="true"
                                    className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                >
                                    <Database className="size-4" />
                                </span>
                                <div>
                                    <CardTitle className="text-sm">
                                        Backup &amp; Archive Export
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        Read-only JSON snapshot &amp; NDJSON
                                        audit stream
                                    </CardDescription>
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-3 pt-4">
                            <p className="text-xs text-muted-foreground">
                                Exports{" "}
                                <code className="font-mono text-[11px]">
                                    audit_logs
                                </code>
                                ,{" "}
                                <code className="font-mono text-[11px]">
                                    user_navbar_config
                                </code>
                                ,{" "}
                                <code className="font-mono text-[11px]">
                                    hyperv_hosts
                                </code>
                                , and{" "}
                                <code className="font-mono text-[11px]">
                                    hyperv_vms
                                </code>{" "}
                                without session secrets.
                            </p>

                            <div className="flex flex-wrap items-center gap-2 pt-1">
                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={isPending}
                                    onClick={handleExportBackupJson}
                                >
                                    <FileJson aria-hidden="true" />
                                    Export Backup JSON
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={isPending}
                                    onClick={handleExportNdjson}
                                >
                                    <Download aria-hidden="true" />
                                    Export Audit NDJSON
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </motion.div>
            </div>

            {lastOperationSummary && (
                <div
                    role="status"
                    className="rounded-lg border bg-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground"
                >
                    <span className="font-medium text-foreground">
                        Last operation:
                    </span>{" "}
                    {lastOperationSummary}
                </div>
            )}
        </div>
    );
}

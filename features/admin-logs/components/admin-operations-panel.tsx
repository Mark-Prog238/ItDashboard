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
import { useTranslations } from "@/lib/i18n/client";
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
    setTimeout(() => {
        URL.revokeObjectURL(url);
    }, 1500);
}

export function AdminOperationsPanel({
    defaultRetentionDays,
    totalArchived,
}: AdminOperationsPanelProps) {
    const router = useRouter();
    const t = useTranslations();
    const [isPending, startTransition] = useTransition();

    const [selectedCacheTarget, setSelectedCacheTarget] =
        useState<string>("all");
    const [retentionDays, setRetentionDays] = useState<string>(
        String(defaultRetentionDays)
    );
    const [confirmArchive, setConfirmArchive] = useState(false);
    const [lastOperationSummary, setLastOperationSummary] = useState<
        string | null
    >(null);

    const resolveGroupLabel = (groupId: string, fallback: string): string => {
        switch (groupId) {
            case "pos-devices":
                return t("admin.cacheTags.posDevicesLabel");
            case "pos-users":
                return t("admin.cacheTags.posUsersLabel");
            case "security-advisories":
                return t("admin.cacheTags.advisoriesLabel");
            case "service-status":
                return t("admin.cacheTags.serviceStatusLabel");
            case "hyperv":
                return t("admin.cacheTags.hypervLabel");
            case "audit":
                return t("auditLogs.pageTitle");
            default:
                return fallback;
        }
    };

    const cacheTargetLabel =
        selectedCacheTarget === "all"
            ? t("admin.cacheTags.allLabel")
            : (() => {
                  const found = CACHE_TAG_GROUPS.find(
                      (g) => g.id === selectedCacheTarget
                  );
                  return found
                      ? resolveGroupLabel(found.id, found.label)
                      : selectedCacheTarget;
              })();

    const handleCacheCleanup = (targetOverride?: string) => {
        const target = targetOverride ?? selectedCacheTarget;
        startTransition(async () => {
            const res = await refreshDashboardCacheAction(target);
            if (!res.ok) {
                toast.add({
                    title: t("admin.opsCacheFailedTitle"),
                    description: res.error,
                    type: "error",
                });
                return;
            }
            const summary = t("admin.server.cacheRevalidated", {
                tag: `${res.target} (${res.invalidatedTags.length} / ${res.clearedMemoryEntries})`,
            });
            setLastOperationSummary(summary);
            toast.add({
                title: t("admin.opsCacheSuccessTitle"),
                description: summary,
                type: "success",
            });
            router.refresh();
        });
    };

    const handleArchiveLogs = (dryRun: boolean) => {
        const trimmed = retentionDays.trim();
        const parsedDays = Number(trimmed);
        if (
            !trimmed ||
            !Number.isInteger(parsedDays) ||
            parsedDays < 1 ||
            parsedDays > 3650
        ) {
            toast.add({
                title: t("admin.opsArchiveFailedTitle"),
                description: t("admin.opsRetentionInvalid"),
                type: "error",
            });
            return;
        }

        if (!dryRun && !confirmArchive) {
            setConfirmArchive(true);
            return;
        }
        setConfirmArchive(false);

        startTransition(async () => {
            const res = await runAuditArchiveAction({
                retentionDays: parsedDays,
                dryRun,
            });
            if (!res.ok) {
                toast.add({
                    title: t("admin.opsArchiveFailedTitle"),
                    description: res.error,
                    type: "error",
                });
                return;
            }

            const { result } = res;
            const summary = result.dryRun
                ? t("admin.server.dryRunResult", {
                      count: result.candidateCount,
                      days: result.retentionDays,
                  })
                : t("admin.server.archiveResult", {
                      count: result.archivedCount,
                      days: result.retentionDays,
                  });

            setLastOperationSummary(summary);
            toast.add({
                title: result.dryRun
                    ? t("admin.opsArchiveDryRunTitle")
                    : t("admin.opsArchiveSuccessTitle"),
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
                    title: t("admin.opsArchiveExportFailedTitle"),
                    description: res.error,
                    type: "error",
                });
                return;
            }
            triggerBrowserDownload(res.filename, res.content, res.mimeType);
            const summary = `${t("admin.server.archiveExportSuccess")} (${res.recordCount} · ${res.filename})`;
            setLastOperationSummary(summary);
            toast.add({
                title: t("admin.opsArchiveExportSuccessTitle"),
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
                    title: t("admin.opsBackupFailedTitle"),
                    description: res.error,
                    type: "error",
                });
                return;
            }
            triggerBrowserDownload(res.filename, res.content, res.mimeType);
            const summary = `${t("admin.server.backupSuccess")} (${res.recordCount} · ${res.filename})`;
            setLastOperationSummary(summary);
            toast.add({
                title: t("admin.opsBackupSuccessTitle"),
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
                                        {t("admin.opsCacheTitle")}
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        {t("admin.opsCacheDesc")}
                                    </CardDescription>
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-3 pt-4">
                            <div className="space-y-1.5">
                                <Label htmlFor="admin-cache-target">
                                    {t("admin.opsCacheSelectLabel")}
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
                                            {t("admin.cacheTags.allLabel")}
                                        </SelectItem>
                                        {CACHE_TAG_GROUPS.map((g) => (
                                            <SelectItem key={g.id} value={g.id}>
                                                {resolveGroupLabel(g.id, g.label)}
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
                                    {isPending
                                        ? t("admin.opsCacheRunning")
                                        : t("admin.opsCacheBtn")}
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={isPending}
                                    onClick={() => handleCacheCleanup("all")}
                                >
                                    <Sparkles aria-hidden="true" />
                                    {t("admin.cacheTags.allLabel")}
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
                                        {t("admin.opsArchiveTitle")}
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        {t("admin.opsArchiveDesc")} ({totalArchived})
                                    </CardDescription>
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-3 pt-4">
                            <div className="space-y-1.5">
                                <Label htmlFor="admin-retention-days">
                                    {t("admin.opsRetentionLabel")}
                                </Label>
                                <Input
                                    id="admin-retention-days"
                                    type="number"
                                    min={1}
                                    max={3650}
                                    value={retentionDays}
                                    onChange={(e) => {
                                        setRetentionDays(e.target.value);
                                        setConfirmArchive(false);
                                    }}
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
                                    {t("admin.opsDryRunBtn")}
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant={
                                        confirmArchive ? "destructive" : "default"
                                    }
                                    disabled={isPending}
                                    onClick={() => handleArchiveLogs(false)}
                                >
                                    <Archive aria-hidden="true" />
                                    {confirmArchive
                                        ? t("admin.opsConfirmArchiveBtn")
                                        : t("admin.opsRunArchiveBtn")}
                                </Button>
                                {confirmArchive && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        disabled={isPending}
                                        onClick={() => setConfirmArchive(false)}
                                    >
                                        {t("common.cancel")}
                                    </Button>
                                )}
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
                                        {t("admin.opsBackupTitle")}
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        {t("admin.opsBackupDesc")}
                                    </CardDescription>
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-3 pt-4">
                            <p className="text-xs text-muted-foreground">
                                <code className="font-mono text-[11px]">
                                    audit_logs, user_navbar_config, hyperv_hosts, hyperv_vms
                                </code>
                            </p>

                            <div className="flex flex-wrap items-center gap-2 pt-1">
                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={isPending}
                                    onClick={handleExportBackupJson}
                                >
                                    <FileJson aria-hidden="true" />
                                    {t("admin.opsExportBackupBtn")}
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={isPending}
                                    onClick={handleExportNdjson}
                                >
                                    <Download aria-hidden="true" />
                                    {t("admin.opsExportArchiveBtn")}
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
                        {t("admin.opsLastOperation")}
                    </span>{" "}
                    {lastOperationSummary}
                </div>
            )}
        </div>
    );
}

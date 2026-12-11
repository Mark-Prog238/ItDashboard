"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  ExternalLinkIcon,
  FlameIcon,
  SearchIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  TerminalSquareIcon,
} from "lucide-react";
import { cn } from "cn";
import { KpiCard, KpiGrid } from "@/components/dashboard/kpi-card";
import {
  EASE_OUT,
  FadeIn,
  MotionProvider,
  Stagger,
  StaggerItem,
} from "@/components/motion/motion-primitives";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTranslations } from "@/lib/i18n/client";
import type {
  AdvisorySeverity,
  AdvisorySource,
  SecurityAdvisoriesResult,
} from "../types";
import { AdvisoriesCharts } from "./advisories-charts";

const SEVERITY_BADGE_CLASSES: Record<AdvisorySeverity, string> = {
  Critical:
    "bg-destructive/15 text-destructive ring-1 ring-destructive/30",
  High:
    "bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/30",
  Medium:
    "bg-sky-500/15 text-sky-700 dark:text-sky-300 ring-1 ring-sky-500/30",
  Low: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/30",
  Unknown: "bg-muted text-muted-foreground ring-1 ring-foreground/10",
};

const SOURCE_LABELS: Record<AdvisorySource, string> = {
  "ubuntu-usn": "Ubuntu USN",
  "cisa-kev": "CISA KEV",
  "nvd-cve": "NVD CVE",
};

function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toISOString().slice(0, 10);
  } catch {
    return iso;
  }
}

export interface AdvisoriesPanelProps {
  data: SecurityAdvisoriesResult;
}

export function AdvisoriesPanel({ data }: AdvisoriesPanelProps) {
  const t = useTranslations();
  const [searchQuery, setSearchQuery] = React.useState("");
  const [severityFilter, setSeverityFilter] = React.useState<string>("all");
  const [sourceFilter, setSourceFilter] = React.useState<string>("all");
  const [kevOnly, setKevOnly] = React.useState(false);

  const degradedSources = data.sources.filter((s) => !s.ok);
  const allFeedsDownEmpty =
    data.advisories.length === 0 &&
    data.sources.length > 0 &&
    degradedSources.length === data.sources.length;

  const severityLabelMap: Record<string, string> = {
    all: t("advisories.filterAllSeverities"),
    Critical: t("advisories.severities.Critical"),
    High: t("advisories.severities.High"),
    Medium: t("advisories.severities.Medium"),
    Low: t("advisories.severities.Low"),
    Unknown: t("advisories.severities.Unknown"),
  };

  const sourceLabelMap: Record<string, string> = {
    all: t("advisories.filterAllSources"),
    "ubuntu-usn": "Ubuntu USN",
    "cisa-kev": "CISA KEV",
    "nvd-cve": "NVD CVE",
  };

  const filteredAdvisories = React.useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return data.advisories.filter((adv) => {
      if (severityFilter !== "all" && adv.severity !== severityFilter) {
        return false;
      }
      if (sourceFilter !== "all" && adv.source !== sourceFilter) {
        return false;
      }
      if (kevOnly && !adv.isActivelyExploited) {
        return false;
      }
      if (!needle) return true;

      const idMatch = adv.id.toLowerCase().includes(needle);
      const titleMatch = adv.title.toLowerCase().includes(needle);
      const summaryMatch = adv.summary.toLowerCase().includes(needle);
      const productMatch = adv.affectedProducts.some((p) =>
        p.toLowerCase().includes(needle)
      );
      return idMatch || titleMatch || summaryMatch || productMatch;
    });
  }, [data.advisories, searchQuery, severityFilter, sourceFilter, kevOnly]);

  const filteredSummary = React.useMemo(
    () => ({
      total: filteredAdvisories.length,
      critical: filteredAdvisories.filter((a) => a.severity === "Critical")
        .length,
      high: filteredAdvisories.filter((a) => a.severity === "High").length,
      medium: filteredAdvisories.filter((a) => a.severity === "Medium").length,
      low: filteredAdvisories.filter((a) => a.severity === "Low").length,
      unknown: filteredAdvisories.filter((a) => a.severity === "Unknown")
        .length,
      kevCount: filteredAdvisories.filter((a) => a.isActivelyExploited).length,
      ubuntuCount: filteredAdvisories.filter((a) => a.source === "ubuntu-usn")
        .length,
      cisaCount: filteredAdvisories.filter((a) => a.source === "cisa-kev")
        .length,
      nvdCount: filteredAdvisories.filter((a) => a.source === "nvd-cve").length,
    }),
    [filteredAdvisories]
  );

  return (
    <MotionProvider>
      <div className="space-y-6">
        <Stagger>
          <KpiGrid>
            <StaggerItem>
              <KpiCard
                title={t("advisories.kpiTotal")}
                value={data.summary.total}
                description={`${t("status.updatedPrefix")} ${formatShortDate(data.fetchedAt)}`}
                icon={<ShieldCheckIcon />}
                tone="default"
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                title={t("advisories.kpiCriticalHigh")}
                value={data.summary.critical + data.summary.high}
                description={t("advisories.kpiCriticalHighDesc", {
                  critical: data.summary.critical,
                  high: data.summary.high,
                })}
                icon={<ShieldAlertIcon />}
                tone={
                  data.summary.critical > 0
                    ? "danger"
                    : data.summary.high > 0
                    ? "warning"
                    : "default"
                }
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                title={t("advisories.kpiKev")}
                value={data.summary.kevCount}
                description={t("advisories.kpiKevDesc")}
                icon={<FlameIcon />}
                tone={data.summary.kevCount > 0 ? "danger" : "success"}
              />
            </StaggerItem>
            <StaggerItem>
              <KpiCard
                title={t("advisories.kpiHealthySources")}
                value={`${data.sources.length - degradedSources.length} / ${data.sources.length}`}
                description={t("advisories.kpiHealthySourcesDesc", {
                  total: data.sources.length,
                })}
                icon={<TerminalSquareIcon />}
                tone={degradedSources.length > 0 ? "warning" : "brand"}
              />
            </StaggerItem>
          </KpiGrid>
        </Stagger>

        {degradedSources.length > 0 ? (
          <Alert variant="destructive">
            <AlertTriangleIcon />
            <AlertTitle>
              {t("advisories.degradedTitle")} ({degradedSources.length} /{" "}
              {data.sources.length})
            </AlertTitle>
            <AlertDescription>
              {degradedSources
                .map((s) => `${s.label}: ${s.error ?? t("common.unknown")}`)
                .join(" | ")}
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-card p-3 ring-1 ring-foreground/10">
          <span className="text-xs font-medium text-muted-foreground">
            {t("advisories.upstreamFeedHealth")}
          </span>
          {data.sources.map((src) => (
            <span
              key={src.source}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium tabular-nums",
                src.ok
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
              )}
            >
              {src.ok ? (
                <CheckCircle2Icon className="size-3.5" />
              ) : (
                <AlertTriangleIcon className="size-3.5" />
              )}
              {src.label} ({src.count})
            </span>
          ))}
        </div>

        <FadeIn delay={0.05}>
          <AdvisoriesCharts
            advisories={filteredAdvisories}
            summary={filteredSummary}
          />
        </FadeIn>

        <FadeIn delay={0.1}>
          <div className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative flex-1">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t("advisories.searchPlaceholder")}
                  aria-label={t("advisories.searchAria")}
                  className="pl-8"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={severityFilter}
                  onValueChange={(val) => setSeverityFilter(val ?? "all")}
                >
                  <SelectTrigger
                    aria-label={t("advisories.filterAllSeverities")}
                    className="w-40"
                  >
                    <SelectValue>
                      {severityLabelMap[severityFilter] ??
                        t("advisories.filterAllSeverities")}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">
                      {t("advisories.filterAllSeverities")}
                    </SelectItem>
                    <SelectItem value="Critical">
                      {t("advisories.severities.Critical")}
                    </SelectItem>
                    <SelectItem value="High">
                      {t("advisories.severities.High")}
                    </SelectItem>
                    <SelectItem value="Medium">
                      {t("advisories.severities.Medium")}
                    </SelectItem>
                    <SelectItem value="Low">
                      {t("advisories.severities.Low")}
                    </SelectItem>
                    <SelectItem value="Unknown">
                      {t("advisories.severities.Unknown")}
                    </SelectItem>
                  </SelectContent>
                </Select>

                <Select
                  value={sourceFilter}
                  onValueChange={(val) => setSourceFilter(val ?? "all")}
                >
                  <SelectTrigger
                    aria-label={t("advisories.filterAllSources")}
                    className="w-40"
                  >
                    <SelectValue>
                      {sourceLabelMap[sourceFilter] ??
                        t("advisories.filterAllSources")}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">
                      {t("advisories.filterAllSources")}
                    </SelectItem>
                    <SelectItem value="ubuntu-usn">Ubuntu USN</SelectItem>
                    <SelectItem value="cisa-kev">CISA KEV</SelectItem>
                    <SelectItem value="nvd-cve">NVD CVE</SelectItem>
                  </SelectContent>
                </Select>

                <Button
                  type="button"
                  variant={kevOnly ? "default" : "outline"}
                  size="default"
                  onClick={() => setKevOnly((prev) => !prev)}
                  aria-pressed={kevOnly}
                >
                  <FlameIcon className="size-3.5" />
                  {t("advisories.kevOnlyBtn")}
                </Button>

                {(searchQuery ||
                  severityFilter !== "all" ||
                  sourceFilter !== "all" ||
                  kevOnly) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="default"
                    onClick={() => {
                      setSearchQuery("");
                      setSeverityFilter("all");
                      setSourceFilter("all");
                      setKevOnly(false);
                    }}
                  >
                    {t("common.reset")}
                  </Button>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between border-b pb-2 text-xs text-muted-foreground">
              <span className="tabular-nums">
                {t("advisories.showingCount", {
                  shown: filteredAdvisories.length,
                  total: data.advisories.length,
                })}
              </span>
            </div>

            {filteredAdvisories.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed py-12 text-center">
                <p className="text-sm font-medium">
                  {allFeedsDownEmpty
                    ? t("advisories.emptyDegradedTitle")
                    : t("advisories.emptyFilteredTitle")}
                </p>
                <p className="max-w-md text-xs text-muted-foreground">
                  {allFeedsDownEmpty
                    ? t("advisories.emptyDegradedDesc")
                    : t("advisories.emptyFilteredDesc")}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                <AnimatePresence initial={false}>
                  {filteredAdvisories.map((adv) => (
                    <motion.article
                      key={`${adv.source}-${adv.id}`}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.22, ease: EASE_OUT }}
                      className="flex flex-col gap-3 py-4 first:pt-1 last:pb-1 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
                            {adv.id}
                          </span>
                          <span
                            className={cn(
                              "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium",
                              SEVERITY_BADGE_CLASSES[adv.severity]
                            )}
                          >
                            {t(`advisories.severities.${adv.severity}`)}
                          </span>
                          {adv.isActivelyExploited ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-destructive/15 px-2 py-0.5 text-xs font-semibold text-destructive ring-1 ring-destructive/30">
                              <FlameIcon className="size-3" />
                              {t("advisories.kevBadge")}
                            </span>
                          ) : null}
                          {adv.cvssScore !== null ? (
                            <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-foreground tabular-nums">
                              CVSS {adv.cvssScore.toFixed(1)}
                            </span>
                          ) : null}
                          <span className="inline-flex items-center rounded-md bg-muted/70 px-2 py-0.5 text-xs text-muted-foreground">
                            {SOURCE_LABELS[adv.source]}
                          </span>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {t("advisories.publishedLabel")}{" "}
                            {formatShortDate(adv.publishedAt)}
                          </span>
                        </div>

                        <h3 className="text-sm font-semibold text-foreground">
                          {adv.title}
                        </h3>

                        <p className="text-sm text-muted-foreground">
                          {adv.summary}
                        </p>

                        {adv.affectedProducts.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <span className="text-xs text-muted-foreground">
                              {t("advisories.affectedLabel")}
                            </span>
                            {adv.affectedProducts.slice(0, 6).map((prod) => (
                              <span
                                key={prod}
                                className="inline-flex items-center rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground"
                              >
                                {prod}
                              </span>
                            ))}
                            {adv.affectedProducts.length > 6 ? (
                              <span className="text-xs text-muted-foreground tabular-nums">
                                {t("advisories.moreCount", {
                                  count: adv.affectedProducts.length - 6,
                                })}
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </div>

                      {adv.referenceUrl &&
                      adv.referenceUrl.startsWith("https://") ? (
                        <div className="shrink-0 pt-1 sm:pt-0">
                          <a
                            href={adv.referenceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={cn(
                              buttonVariants({ variant: "outline", size: "sm" }),
                              "gap-1.5"
                            )}
                          >
                            {t("advisories.openAdvisory")}
                            <ExternalLinkIcon className="size-3.5" />
                          </a>
                        </div>
                      ) : null}
                    </motion.article>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>
        </FadeIn>
      </div>
    </MotionProvider>
  );
}

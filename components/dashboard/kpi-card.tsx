import * as React from "react";
import { cn } from "cn";

export type KpiTone = "default" | "brand" | "success" | "warning" | "danger";

const toneIcon: Record<KpiTone, string> = {
  default: "bg-muted text-muted-foreground",
  brand: "bg-primary/10 text-primary",
  success: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  warning: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  danger: "bg-destructive/10 text-destructive",
};

interface KpiCardProps {
  title: string;
  value: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: KpiTone;
  className?: string;
}

/**
 * Compact metric card. Server-safe (no hooks), numbers use tabular figures.
 */
export function KpiCard({
  title,
  value,
  description,
  icon,
  tone = "default",
  className,
}: KpiCardProps) {
  return (
    <div
      className={cn(
        "flex h-full flex-col justify-between gap-4 rounded-xl bg-card p-4 text-card-foreground ring-1 ring-foreground/10",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{title}</p>
        {icon ? (
          <span
            aria-hidden="true"
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4",
              toneIcon[tone]
            )}
          >
            {icon}
          </span>
        ) : null}
      </div>
      <div className="space-y-1">
        <div className="text-3xl font-semibold tracking-tight tabular-nums">
          {value}
        </div>
        {description ? (
          <p className="text-xs text-muted-foreground">{description}</p>
        ) : null}
      </div>
    </div>
  );
}

export function KpiGrid({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4",
        className
      )}
    >
      {children}
    </div>
  );
}

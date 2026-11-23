import * as React from "react";
import { cn } from "cn";

interface PageHeaderProps {
  title: string;
  description?: React.ReactNode;
  /** small label above the title, e.g. the category name */
  eyebrow?: string;
  /** right-aligned slot for primary actions (buttons, filters) */
  actions?: React.ReactNode;
  className?: string;
}

/**
 * Standard page heading used by every dashboard route so spacing,
 * type scale and action placement stay identical across the app.
 */
export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between",
        className
      )}
    >
      <div className="min-w-0 space-y-1">
        {eyebrow ? (
          <p className="text-xs font-medium uppercase tracking-wider text-primary">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="text-2xl font-semibold tracking-tight text-balance">
          {title}
        </h1>
        {description ? (
          <p className="max-w-2xl text-sm text-muted-foreground text-pretty">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}

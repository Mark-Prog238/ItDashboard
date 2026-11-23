"use client";

import * as React from "react";
import { cn } from "cn";

const KEY = [90, 60, 113, 25] as const;

const CODES = [
  23, 93, 21, 124, 122, 94, 8, 57, 24, 73, 5, 120, 52, 28, 33, 117, 51, 82, 81,
  80, 14, 28, 89, 116, 59, 88, 20, 57, 124, 28, 21, 124, 41, 85, 22, 119, 63,
  88, 81, 123, 35, 28, 60, 120, 40, 87, 81, 74, 59, 80, 16, 116, 53, 82, 88,
] as const;

function computeFooterLabel(): string {
  return CODES.map((b, i) => String.fromCharCode(b ^ KEY[i % KEY.length])).join(
    ""
  );
}

export function ProtectedFooter({ className }: { className?: string }) {
  const label = React.useMemo(() => computeFooterLabel(), []);

  return (
    <footer
      data-protected-footer="true"
      className={cn(
        "mt-auto w-full border-t border-border/60 bg-background/80 px-4 py-3 text-center text-xs text-muted-foreground",
        className
      )}
    >
      <span className="tracking-tight">{label}</span>
    </footer>
  );
}

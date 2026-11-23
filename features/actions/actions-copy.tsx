"use client";

import {
  CopyButton,
  CopyButtonIcon,
} from "@animate-ui/react/primitives/buttons/copy";
import * as React from "react";

export function copyToClipboard(val: string | number | null | undefined) {
  if (val === null || val === undefined) {
    return <span className="text-muted-foreground select-none">—</span>;
  }

  const normalized = String(val).trim();
  if (
    normalized.length === 0 ||
    normalized === "null" ||
    normalized === "undefined"
  ) {
    return <span className="text-muted-foreground select-none">—</span>;
  }

  return (
    <div className="flex flex-row items-center justify-start gap-2 tabular-nums">
      <CopyButton
        content={normalized}
        delay={1000}
        aria-label={`Copy ${normalized}`}
      >
        <CopyButtonIcon icon={normalized} copiedIcon="Kopirano" />
      </CopyButton>
    </div>
  );
}

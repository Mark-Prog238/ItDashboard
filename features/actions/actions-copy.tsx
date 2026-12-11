"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "@/components/ui/toast";
import { useTranslations } from "@/lib/i18n/client";

export async function copyTextWithFallback(text: string): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback to execCommand below (common on non-HTTPS LAN origins)
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.top = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function CopyValueButton({ value }: { value: string }) {
  const t = useTranslations();
  const [copied, setCopied] = React.useState(false);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    const ok = await copyTextWithFallback(value);
    if (!ok) {
      toast.add({
        title: t("common.copyFailed"),
        description: value,
        type: "error",
      });
      return;
    }
    setCopied(true);
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, 1000);
  };

  return (
    <div className="flex flex-row items-center justify-start gap-2 tabular-nums">
      <button
        type="button"
        onClick={() => void handleCopy()}
        aria-label={t("common.copyValue", { value })}
        className="inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {copied ? (
          <>
            <Check className="size-3.5 text-emerald-500" aria-hidden="true" />
            <span className="text-emerald-600 dark:text-emerald-400">
              {t("common.copied")}
            </span>
          </>
        ) : (
          <>
            <span>{value}</span>
            <Copy
              className="size-3 opacity-0 transition-opacity group-hover:opacity-60 hover:opacity-100"
              aria-hidden="true"
            />
          </>
        )}
      </button>
    </div>
  );
}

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

  return <CopyValueButton value={normalized} />;
}

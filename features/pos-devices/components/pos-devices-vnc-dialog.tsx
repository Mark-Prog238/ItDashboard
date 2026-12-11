"use client";

import * as React from "react";
import {
  Activity,
  CheckCircle2,
  Copy,
  Loader2,
  Monitor,
  Terminal,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { copyTextWithFallback } from "@/features/actions/actions-copy";
import { useTranslations } from "@/lib/i18n/client";
import { checkHostVncStatus } from "../functions/pos-devices-functions-checkVnc";
import {
  isValidIpv4Address,
  launchVncApp,
  type TcpPingResult,
} from "../functions/pos-devices-functions-pingVnc";
import { useDeviceDialog } from "../stores/use-device-dialog";

export default function PosDevicesVncDialog() {
  const { open, mode, selectedDevice, closeEdit, clearSelection } =
    useDeviceDialog();
  const t = useTranslations();
  const isOpen = open && mode === "vnc" && !!selectedDevice;
  const ip = selectedDevice?.PosCurrentIPV4?.trim() ?? "";
  const hasValidIp = isValidIpv4Address(ip);
  const unitLabel =
    selectedDevice?.Vehicle ||
    selectedDevice?.Name ||
    String(selectedDevice?.ValkirePosUnitID ?? "");

  const [probingIp, setProbingIp] = React.useState<string | null>(null);
  const [statusState, setStatusState] = React.useState<{
    ip: string;
    result: TcpPingResult;
  } | null>(null);

  const status = statusState?.ip === ip ? statusState.result : null;
  const probing = (probingIp === ip || (isOpen && hasValidIp && status === null)) && Boolean(ip);

  const runProbe = React.useCallback(
    async (targetIp: string) => {
      if (!targetIp || !isValidIpv4Address(targetIp)) return;
      setProbingIp(targetIp);
      try {
        const res = await checkHostVncStatus(targetIp, 5900);
        setStatusState({ ip: targetIp, result: res });
      } catch {
        setStatusState({
          ip: targetIp,
          result: {
            host: targetIp,
            port: 5900,
            online: false,
            error: t("posDevices.vncCheckNetworkError"),
          },
        });
      } finally {
        setProbingIp((prev) => (prev === targetIp ? null : prev));
      }
    },
    [t]
  );

  React.useEffect(() => {
    if (!isOpen || !hasValidIp) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (!cancelled) {
        void runProbe(ip);
      }
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, hasValidIp, ip, runProbe]);

  const copyCommand = async (text: string, label: string) => {
    if (!hasValidIp) return;
    const ok = await copyTextWithFallback(text);
    if (ok) {
      toast.add({
        title: t("common.copySuccess"),
        description: `${label}: ${text}`,
        type: "success",
      });
    } else {
      toast.add({
        title: t("common.copyFailed"),
        description: text,
        type: "error",
      });
    }
  };

  const handleLaunchVnc = () => {
    if (!hasValidIp) {
      toast.add({
        title: t("posDevices.vncInvalidIpTitle"),
        description: t("posDevices.vncInvalidIpDesc"),
        type: "warning",
      });
      return;
    }
    launchVncApp(ip);
    toast.add({
      title: t("posDevices.vncLaunchingTitle", { ip }),
      description: t("posDevices.vncLaunchingDesc"),
      type: "info",
    });
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) closeEdit();
      }}
      onOpenChangeComplete={(nextOpen) => {
        if (!nextOpen) clearSelection();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Monitor className="size-4" />
            </span>
            <div>
              <DialogTitle className="font-semibold">
                {t("posDevices.vncDialogTitle", { unit: unitLabel })}
              </DialogTitle>
              <DialogDescription className="font-mono text-xs tabular-nums">
                {ip ? `${ip}:5900` : t("posDevices.vncNoIp")}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              {!hasValidIp ? (
                <XCircle className="size-4 text-destructive" />
              ) : probing ? (
                <Loader2 className="size-4 animate-spin text-muted-foreground" />
              ) : status?.online ? (
                <CheckCircle2 className="size-4 text-emerald-500" />
              ) : (
                <XCircle className="size-4 text-destructive" />
              )}
              <div>
                <p className="font-medium text-foreground">
                  {!hasValidIp
                    ? t("posDevices.vncInvalidIpTitle")
                    : probing
                      ? t("posDevices.vncChecking")
                      : status?.online
                        ? t("posDevices.vncReachable", {
                            ms: status.latencyMs ?? 0,
                          })
                        : t("posDevices.vncUnreachable")}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {status?.banner
                    ? t("posDevices.vncBanner", { banner: status.banner })
                    : status?.error
                      ? status.error
                      : t("posDevices.vncDiagnosticsDefault")}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={probing || !hasValidIp}
              onClick={() => void runProbe(ip)}
            >
              <Activity className="size-3" />
              {t("posDevices.vncPingBtn")}
            </Button>
          </div>

          <div className="space-y-2 rounded-lg border p-3">
            <p className="text-xs font-medium text-foreground">
              {t("posDevices.vncLaunchTitle")}
            </p>
            <Button
              type="button"
              variant="default"
              size="sm"
              className="w-full gap-1.5"
              disabled={!hasValidIp}
              onClick={handleLaunchVnc}
            >
              <Monitor className="size-3.5" />
              {t("posDevices.vncRunAppBtn")}
            </Button>
          </div>

          <div className="space-y-1.5 rounded-lg border bg-muted/20 p-3 text-xs">
            <p className="font-medium text-muted-foreground">
              {t("posDevices.vncCliTitle")}
            </p>
            <div className="flex items-center justify-between gap-2 rounded border bg-background px-2.5 py-1.5 font-mono text-[11px] tabular-nums">
              <span className="truncate">
                {hasValidIp ? `${ip}:5900` : "—"}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={!hasValidIp}
                onClick={() =>
                  void copyCommand(`${ip}:5900`, t("posDevices.vncHostLabel"))
                }
              >
                <Copy className="size-3" />
                {t("posDevices.vncCopyHost")}
              </Button>
            </div>
            <div className="flex items-center justify-between gap-2 rounded border bg-background px-2.5 py-1.5 font-mono text-[11px] tabular-nums">
              <span className="truncate">
                {hasValidIp ? `tvnviewer.exe ${ip}::5900` : "—"}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={!hasValidIp}
                onClick={() =>
                  void copyCommand(
                    `tvnviewer.exe ${ip}::5900`,
                    t("posDevices.vncCliLabel")
                  )
                }
              >
                <Terminal className="size-3" />
                {t("posDevices.vncCopyCli")}
              </Button>
            </div>
          </div>
        </div>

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
  );
}

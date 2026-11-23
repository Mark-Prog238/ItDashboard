"use client";

import * as React from "react";
import {
  Activity,
  CheckCircle2,
  Copy,
  ExternalLink,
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
import { checkHostVncStatus } from "../functions/pos-devices-functions-checkVnc";
import {
  launchVncApp,
  type TcpPingResult,
} from "../functions/pos-devices-functions-pingVnc";
import { useDeviceDialog } from "../stores/use-device-dialog";

export default function PosDevicesVncDialog() {
  const { mode, selectedDevice, closeEdit } = useDeviceDialog();
  const isOpen = mode === "vnc" && !!selectedDevice;
  const ip = selectedDevice?.PosCurrentIPV4?.trim() ?? "";
  const unitLabel =
    selectedDevice?.Vehicle ||
    selectedDevice?.Name ||
    String(selectedDevice?.ValkirePosUnitID ?? "");

  const [probingIp, setProbingIp] = React.useState<string | null>(null);
  const [statusState, setStatusState] = React.useState<{
    ip: string;
    result: TcpPingResult;
  } | null>(null);

  const probing = probingIp === ip && Boolean(ip);
  const status = statusState?.ip === ip ? statusState.result : null;

  const runProbe = React.useCallback(async (targetIp: string) => {
    if (!targetIp) return;
    setProbingIp(targetIp);
    try {
      const res = await checkHostVncStatus(targetIp, 5900);
      setStatusState({ ip: targetIp, result: res });
    } finally {
      setProbingIp((prev) => (prev === targetIp ? null : prev));
    }
  }, []);

  React.useEffect(() => {
    if (!isOpen || !ip) return;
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
  }, [isOpen, ip, runProbe]);

  const copyCommand = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.add({
        title: "Skopirano v odložišče",
        description: `${label}: ${text}`,
        type: "success",
      });
    } catch {
      toast.add({
        title: "Kopiranje ni uspelo",
        description: text,
        type: "error",
      });
    }
  };

  const openPopoutWindow = () => {
    if (!ip) return;
    const popup = window.open(
      `vnc://${ip}:5900`,
      `vnc_${ip.replace(/\./g, "_")}`,
      "width=1024,height=768,menubar=no,toolbar=no,location=no,status=no"
    );
    if (!popup) {
      launchVncApp(ip);
    }
    toast.add({
      title: `Odpiram VNC okno (${ip}:5900)`,
      description: `Zaganjam VNC povezavo za ${unitLabel}.`,
      type: "info",
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeEdit()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Monitor className="size-4" />
            </span>
            <div>
              <DialogTitle className="font-semibold">
                VNC Remote Connection — {unitLabel}
              </DialogTitle>
              <DialogDescription className="font-mono text-xs tabular-nums">
                {ip ? `${ip}:5900` : "Brez IPv4 naslova"}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              {probing ? (
                <Loader2 className="size-4 animate-spin text-muted-foreground" />
              ) : status?.online ? (
                <CheckCircle2 className="size-4 text-emerald-500" />
              ) : (
                <XCircle className="size-4 text-destructive" />
              )}
              <div>
                <p className="font-medium text-foreground">
                  {probing
                    ? "Preverjam VNC vrata 5900..."
                    : status?.online
                      ? `VNC strežnik dosegljiv (${status.latencyMs ?? 0} ms)`
                      : `VNC vrata 5900 nedosegljiva`}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {status?.banner
                    ? `RFB protokol: ${status.banner}`
                    : status?.error
                      ? status.error
                      : "TCP 5900 diagnostika"}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={probing || !ip}
              onClick={() => void runProbe(ip)}
            >
              <Activity className="size-3" />
              Ping
            </Button>
          </div>

          <div className="space-y-2 rounded-lg border p-3">
            <p className="text-xs font-medium text-foreground">
              Zagon namizne VNC aplikacije ali okna
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button
                type="button"
                variant="default"
                size="sm"
                className="w-full gap-1.5"
                disabled={!ip}
                onClick={() => {
                  launchVncApp(ip);
                  toast.add({
                    title: `Zagon VNC aplikacije (${ip}:5900)`,
                    description: "Posredujem vnc:// klic privzeti VNC aplikaciji.",
                    type: "info",
                  });
                }}
              >
                <Monitor className="size-3.5" />
                Run VNC App (vnc://)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full gap-1.5"
                disabled={!ip}
                onClick={openPopoutWindow}
              >
                <ExternalLink className="size-3.5" />
                Open in Window
              </Button>
            </div>
          </div>

          <div className="space-y-1.5 rounded-lg border bg-muted/20 p-3 text-xs">
            <p className="font-medium text-muted-foreground">
              Hitri ukaz za TightVNC / RealVNC / UltraVNC
            </p>
            <div className="flex items-center justify-between gap-2 rounded border bg-background px-2.5 py-1.5 font-mono text-[11px] tabular-nums">
              <span className="truncate">{ip}:5900</span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => void copyCommand(`${ip}:5900`, "VNC naslov")}
              >
                <Copy className="size-3" />
                Copy Host
              </Button>
            </div>
            <div className="flex items-center justify-between gap-2 rounded border bg-background px-2.5 py-1.5 font-mono text-[11px] tabular-nums">
              <span className="truncate">tvnviewer.exe {ip}::5900</span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() =>
                  void copyCommand(`tvnviewer.exe ${ip}::5900`, "TightVNC ukaz")
                }
              >
                <Terminal className="size-3" />
                Copy CLI
              </Button>
            </div>
          </div>
        </div>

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
  );
}

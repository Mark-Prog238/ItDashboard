"use client";

import { checkHostVncStatus } from "./pos-devices-functions-checkVnc";
import { pingDeviceStatusToast } from "@/app/actions/toasts";
import { toast } from "@/components/ui/toast";

export interface TcpPingResult {
  host: string;
  port: number;
  online: boolean;
  latencyMs?: number;
  banner?: string;
  error?: string;
}

const CLIENT_IPV4_RE =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

export const pingDevice = async (ip: string | null | undefined) => {
  const trimmed = ip?.trim();
  if (!trimmed) {
    toast.add({
      title: "Ping ni mogoč",
      description: "Naprava nima aktivnega IPv4 naslova.",
      type: "warning",
    });
    return;
  }

  const res = await checkHostVncStatus(trimmed, 5900);
  if (res.online) {
    const msg = `Čas odziva: ${res.latencyMs ?? 0}ms`;
    pingDeviceStatusToast(trimmed, "ONLINE", msg);
  } else {
    const msg = `OFFLINE (${res.error ?? "Nedosegljivo"})`;
    pingDeviceStatusToast(trimmed, "OFFLINE", msg);
  }
};

/**
 * Launches VNC Viewer for a POS terminal IP on port 5900:
 * 1. Invokes the native `vnc://<ip>:5900` protocol handler to launch the installed VNC viewer app.
 * 2. Opens the in-dashboard VNC Remote Connection modal window with live TCP 5900 reachability,
 *    one-click app launch, and CLI commands (no automatic file download).
 */
export const launchVncApp = (ip: string) => {
  const trimmed = ip.trim();
  if (!trimmed || !CLIENT_IPV4_RE.test(trimmed)) return;
  try {
    window.location.assign(`vnc://${trimmed}:5900`);
  } catch {
    // Browser will prompt or ignore if no protocol handler is registered
  }
};

export const openVncViewer = (
  ip: string | null | undefined,
  unitLabel?: string | number | null
) => {
  const trimmed = ip?.trim() ?? "";
  if (!trimmed || !CLIENT_IPV4_RE.test(trimmed)) {
    toast.add({
      title: "VNC povezava ni mogoča",
      description: "Naprava nima veljavnega IPv4 naslova.",
      type: "warning",
    });
    return;
  }

  launchVncApp(trimmed);

  toast.add({
    title: `Zagon VNC aplikacije (${trimmed}:5900)`,
    description: unitLabel
      ? `Odpiram VNC povezavo za enoto ${String(unitLabel)} (${trimmed}:5900).`
      : `Odpiram VNC aplikacijo za ${trimmed}:5900.`,
    type: "info",
  });
};

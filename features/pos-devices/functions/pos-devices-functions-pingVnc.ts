"use client";

import { checkHostVncStatus } from "./pos-devices-functions-checkVnc";
import { pingDeviceStatusToast } from "@/app/actions/toasts";
import { toast } from "@/components/ui/toast";
import { getClientLocale } from "@/lib/i18n/client";
import { createTranslator } from "@/lib/i18n/translate";

export interface TcpPingResult {
  host: string;
  port: number;
  online: boolean;
  latencyMs?: number;
  banner?: string;
  error?: string;
}

export const CLIENT_IPV4_RE =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

export function isValidIpv4Address(ip: string | null | undefined): boolean {
  const trimmed = ip?.trim() ?? "";
  return Boolean(trimmed) && CLIENT_IPV4_RE.test(trimmed);
}

export const pingDevice = async (ip: string | null | undefined) => {
  const t = createTranslator(getClientLocale());
  const trimmed = ip?.trim() ?? "";
  if (!isValidIpv4Address(trimmed)) {
    toast.add({
      title: t("posDevices.vncInvalidIpTitle"),
      description: t("posDevices.vncInvalidIpDesc"),
      type: "warning",
    });
    return;
  }

  try {
    const res = await checkHostVncStatus(trimmed, 5900);
    if (res.online) {
      pingDeviceStatusToast(
        trimmed,
        "ONLINE",
        t("posDevices.toastPingOnlineDesc", { ms: res.latencyMs ?? 0 })
      );
    } else {
      const detail = res.error || t("posDevices.toastPingOfflineDesc");
      pingDeviceStatusToast(trimmed, "OFFLINE", detail);
    }
  } catch {
    toast.add({
      title: t("posDevices.vncPingFailedTitle"),
      description: t("posDevices.vncCheckNetworkError"),
      type: "error",
    });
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
  const t = createTranslator(getClientLocale());
  const trimmed = ip?.trim() ?? "";
  if (!isValidIpv4Address(trimmed)) {
    toast.add({
      title: t("posDevices.vncInvalidIpTitle"),
      description: t("posDevices.vncInvalidIpDesc"),
      type: "warning",
    });
    return false;
  }

  launchVncApp(trimmed);

  toast.add({
    title: t("posDevices.vncLaunchingTitle", { ip: trimmed }),
    description: unitLabel
      ? `${String(unitLabel)} (${trimmed}:5900) — ${t("posDevices.vncLaunchingDesc")}`
      : t("posDevices.vncLaunchingDesc"),
    type: "info",
  });
  return true;
};

"use client";

import { toast } from "@/components/ui/toast";
import { getClientLocale } from "@/lib/i18n/client";
import { createTranslator } from "@/lib/i18n/translate";

export function pingDeviceStatusToast(IP: string, status: string, msg: string) {
  const t = createTranslator(getClientLocale());
  const isOnline = status.toUpperCase() === "ONLINE";

  toast.add({
    title: isOnline
      ? t("posDevices.toastPingOnlineTitle", { ip: IP })
      : t("posDevices.toastPingOfflineTitle", { ip: IP }),
    description: msg,
    type: isOnline ? "success" : "error",
  });
}

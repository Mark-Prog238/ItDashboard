"use server";

import { requireAuthorized } from "@/features/auth/functions/auth-ldap-helper";
import { createChildLogger } from "@/lib/logger";
import {
  ALLOWED_VNC_PORT,
  pingVncPort,
  validateVncTarget,
  type TcpPingResult,
} from "./pos-devices-server-pingVnc";

const log = createChildLogger("pos-devices:vnc");

export async function isValidVncTarget(
  ip: string,
  port: number = ALLOWED_VNC_PORT
): Promise<{ valid: boolean; reason?: string }> {
  const res = validateVncTarget(ip, port);
  return res.valid ? { valid: true } : { valid: false, reason: res.reason };
}

export async function checkHostVncStatus(
  ip: string,
  port: number = ALLOWED_VNC_PORT
): Promise<TcpPingResult> {
  // 1. Validate canonical private IPv4 and strict port 5900 BEFORE auth or socket creation
  const validation = validateVncTarget(ip, port);
  if (!validation.valid) {
    log.warn(
      { ip, port, reason: validation.reason },
      "Blocked invalid or SSRF VNC probe target"
    );
    return {
      host: String(ip ?? ""),
      port: Number(port ?? 0),
      online: false,
      error: validation.reason,
    };
  }

  // 2. Enforce RBAC view permission
  const auth = await requireAuthorized(
    "MOBILE_POS_DEVICES_VIEW",
    "pos_device_vnc_ping",
    "ValkirePosUnit"
  );
  if (!auth.ok) {
    return {
      host: validation.ip,
      port: validation.port,
      online: false,
      error: auth.error,
    };
  }

  // 3. Execute bounded TCP handshake against validated target
  return pingVncPort(validation.ip, validation.port, 2500);
}

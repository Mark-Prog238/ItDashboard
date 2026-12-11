import "server-only";
import net from "node:net";

export interface TcpPingResult {
  host: string;
  port: number;
  online: boolean;
  latencyMs?: number;
  banner?: string;
  error?: string;
}

const CANONICAL_IPV4_RE =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

export const ALLOWED_VNC_PORT = 5900;

export type VncTargetValidation =
  | { valid: true; ip: string; port: 5900 }
  | { valid: false; reason: string; code: "invalid_ip" | "private_only" | "network_broadcast" | "invalid_port" };

/**
 * Validates that a VNC probe target is a canonical private LAN IPv4 address
 * (rejecting loopback 127.0.0.0/8, link-local/cloud metadata 169.254.0.0/16,
 * 0.0.0.0/8, multicast/broadcast, hostnames, IPv6, and octal notations)
 * and that the port is strictly 5900.
 */
export function validateVncTarget(
  ip: unknown,
  port: unknown = ALLOWED_VNC_PORT
): VncTargetValidation {
  if (typeof ip !== "string") {
    return { valid: false, reason: "Invalid IPv4 target", code: "invalid_ip" };
  }
  const trimmedIp = ip.trim();
  if (!CANONICAL_IPV4_RE.test(trimmedIp)) {
    return {
      valid: false,
      reason: "Invalid canonical IPv4 address (hostnames, IPv6, and octal blocked)",
      code: "invalid_ip",
    };
  }

  const octets = trimmedIp.split(".").map((part) => Number(part));
  const [a, b, c, d] = octets;

  if (a === 127) {
    return {
      valid: false,
      reason: "Loopback range 127.0.0.0/8 is blocked",
      code: "private_only",
    };
  }
  if (a === 0) {
    return {
      valid: false,
      reason: "Unspecified range 0.0.0.0/8 is blocked",
      code: "private_only",
    };
  }
  if (a === 169 && b === 254) {
    return {
      valid: false,
      reason: "Link-local and metadata range 169.254.0.0/16 is blocked",
      code: "private_only",
    };
  }
  if (a >= 224) {
    return {
      valid: false,
      reason: "Multicast and reserved IPv4 ranges are blocked",
      code: "private_only",
    };
  }

  const isPrivateLan =
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168);

  if (!isPrivateLan) {
    return {
      valid: false,
      reason: "Only private POS LAN IPv4 ranges are permitted",
      code: "private_only",
    };
  }

  // Reject RFC1918 classful network/broadcast extremes while permitting .0/.255 host IPs on /16-/23 subnets.
  const isNetworkOrBroadcast =
    (a === 10 && b === 0 && c === 0 && d === 0) ||
    (a === 10 && b === 255 && c === 255 && d === 255) ||
    (a === 172 && b === 16 && c === 0 && d === 0) ||
    (a === 172 && b === 31 && c === 255 && d === 255) ||
    (a === 192 && b === 168 && (d === 0 || d === 255));

  if (isNetworkOrBroadcast) {
    return {
      valid: false,
      reason: "Network and broadcast addresses are blocked",
      code: "network_broadcast",
    };
  }

  if (
    typeof port !== "number" ||
    !Number.isInteger(port) ||
    port !== ALLOWED_VNC_PORT
  ) {
    return {
      valid: false,
      reason: `Port ${String(port)} is blocked; only VNC port ${ALLOWED_VNC_PORT} is allowed`,
      code: "invalid_port",
    };
  }

  return { valid: true, ip: trimmedIp, port: ALLOWED_VNC_PORT };
}

export function pingVncPort(
  host: string,
  port: number = ALLOWED_VNC_PORT,
  timeoutMs: number = 2500
): Promise<TcpPingResult> {
  const check = validateVncTarget(host, port);
  if (!check.valid) {
    return Promise.resolve({
      host: String(host ?? ""),
      port: Number(port ?? 0),
      online: false,
      error: check.reason,
    });
  }

  return new Promise((resolve) => {
    const start = performance.now();
    const socket = new net.Socket();
    let settled = false;
    let bannerTimer: ReturnType<typeof setTimeout> | null = null;

    const finalize = (result: TcpPingResult) => {
      if (!settled) {
        settled = true;
        if (bannerTimer) {
          clearTimeout(bannerTimer);
          bannerTimer = null;
        }
        socket.destroy();
        resolve(result);
      }
    };

    socket.setTimeout(timeoutMs);

    socket.on("connect", () => {
      const latencyMs = Math.round(performance.now() - start);
      bannerTimer = setTimeout(() => {
        finalize({ host: check.ip, port: check.port, online: true, latencyMs });
      }, 300);
    });

    socket.once("data", (data) => {
      const latencyMs = Math.round(performance.now() - start);
      const banner = data.toString("utf-8").trim().slice(0, 64);
      finalize({
        host: check.ip,
        port: check.port,
        online: true,
        latencyMs,
        banner,
      });
    });

    socket.on("timeout", () => {
      finalize({
        host: check.ip,
        port: check.port,
        online: false,
        error: "timeout",
      });
    });

    socket.on("error", () => {
      finalize({
        host: check.ip,
        port: check.port,
        online: false,
        error: "refused",
      });
    });

    socket.connect(check.port, check.ip);
  });
}

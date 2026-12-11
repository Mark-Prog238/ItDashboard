import { Client } from "ldapts";
import { readFileSync } from "node:fs";
import { createChildLogger } from "@/lib/logger";

const log = createChildLogger("auth:ldap");

export interface LdapUser {
  username: string;
  displayName: string;
  email: string;
  groups: string[];
}

export type LdapFailureReason =
  | "invalid_format"
  | "ldap_not_configured"
  | "invalid_credentials"
  | "password_must_change"
  | "password_expired"
  | "account_locked"
  | "account_disabled"
  | "user_not_found_in_base_dn"
  | "service_error";

export interface LdapDiagnostics {
  inputUsername: string;
  normalizedUsername: string;
  ldapHost: string | null;
  baseDn: string | null;
  adCode?: string | null;
  adCodeDescription?: string | null;
  ldapErrorCode?: number | null;
  ldapErrorName?: string | null;
  ldapMessage?: string | null;
  durationMs: number;
}

export type LdapVerifyResult =
  | {
      ok: true;
      user: LdapUser;
      diagnostics: LdapDiagnostics;
    }
  | {
      ok: false;
      reason: LdapFailureReason;
      diagnostics: LdapDiagnostics;
    };

const AD_SUBCODE_MAP: Record<
  string,
  { reason: LdapFailureReason; description: string }
> = {
  "525": {
    reason: "invalid_credentials",
    description: "ERROR_NO_SUCH_USER (user does not exist in AD)",
  },
  "52e": {
    reason: "invalid_credentials",
    description: "ERROR_LOGON_FAILURE (incorrect username or password)",
  },
  "530": {
    reason: "account_disabled",
    description: "ERROR_INVALID_LOGON_HOURS (logon not permitted at this time)",
  },
  "531": {
    reason: "account_disabled",
    description: "ERROR_INVALID_WORKSTATION (not permitted at this host)",
  },
  "532": {
    reason: "password_expired",
    description: "ERROR_PASSWORD_EXPIRED (AD password expired)",
  },
  "533": {
    reason: "account_disabled",
    description: "ERROR_ACCOUNT_DISABLED (AD account disabled)",
  },
  "701": {
    reason: "account_disabled",
    description: "ERROR_ACCOUNT_EXPIRED (AD account expired)",
  },
  "773": {
    reason: "password_must_change",
    description:
      "ERROR_PASSWORD_MUST_CHANGE (AD pwdLastSet=0; user must change password before logon)",
  },
  "775": {
    reason: "account_locked",
    description: "ERROR_ACCOUNT_LOCKED_OUT (AD account temporarily locked)",
  },
};

function parseAdErrorSubcode(message: string): {
  adCode: string | null;
  mapped: { reason: LdapFailureReason; description: string } | null;
} {
  const match = message.match(/\bdata\s+([0-9a-f]+)\b/i);
  if (!match?.[1]) {
    return { adCode: null, mapped: null };
  }
  const adCode = match[1].toLowerCase();
  return {
    adCode,
    mapped: AD_SUBCODE_MAP[adCode] ?? null,
  };
}

function sanitizeLdapHost(rawUrl: string | undefined): string | null {
  if (!rawUrl?.trim()) return null;
  try {
    return new URL(rawUrl.trim()).host;
  } catch {
    return rawUrl.trim().slice(0, 120);
  }
}

// Dovoljeni znaki v sAMAccountName (prepreči LDAP injection)
const USERNAME_REGEX = /^[a-zA-Z0-9._-]{1,64}$/;

// RFC 4515 escape za vrednosti v LDAP filtrih
function escapeLdapFilter(value: string): string {
  return value.replace(
    /[\\*()\0]/g,
    (c) => "\\" + c.charCodeAt(0).toString(16).padStart(2, "0"),
  );
}

function buildTlsOptions(): { ca?: Buffer[]; rejectUnauthorized: boolean } {
  const caPath = process.env.LDAP_CA_CERT_PATH?.trim();
  if (caPath) {
    try {
      return { ca: [readFileSync(caPath)], rejectUnauthorized: true };
    } catch (err) {
      log.error({ err, caPath }, "Failed to load LDAP CA certificate");
      throw err;
    }
  }

  if (process.env.LDAP_TLS_REJECT_UNAUTHORIZED === "false") {
    log.warn(
      "LDAP TLS certificate verification is disabled via LDAP_TLS_REJECT_UNAUTHORIZED=false",
    );
    return { rejectUnauthorized: false };
  }

  return { rejectUnauthorized: true };
}

export async function verifyLdapCredentialsDetailed(
  inputUsername: string,
  password: string,
): Promise<LdapVerifyResult> {
  const startedAt = Date.now();
  const netbiosDomain = process.env.LDAP_NETBIOS_DOMAIN;
  const ldapUrl = process.env.LDAP_URL;
  const baseDn = process.env.LDAP_BASE_DN ?? null;
  const ldapHost = sanitizeLdapHost(ldapUrl);

  const safeInputUsername = (inputUsername ?? "").trim().slice(0, 128);
  let username = safeInputUsername;
  if (username.includes("\\")) username = username.split("\\").pop() ?? "";
  if (username.includes("@")) username = username.split("@")[0] ?? "";

  if (!safeInputUsername || !password || !USERNAME_REGEX.test(username)) {
    return {
      ok: false,
      reason: "invalid_format",
      diagnostics: {
        inputUsername: safeInputUsername,
        normalizedUsername: username,
        ldapHost,
        baseDn,
        durationMs: Date.now() - startedAt,
      },
    };
  }

  let client: Client | null = null;
  if (!netbiosDomain || !ldapUrl || !baseDn) {
    log.error(
      {
        hasNetbiosDomain: Boolean(netbiosDomain),
        ldapHost,
        baseDn,
      },
      "LDAP configuration is incomplete. Please set LDAP_NETBIOS_DOMAIN, LDAP_URL, and LDAP_BASE_DN in your environment.",
    );
    return {
      ok: false,
      reason: "ldap_not_configured",
      diagnostics: {
        inputUsername: safeInputUsername,
        normalizedUsername: username,
        ldapHost,
        baseDn,
        durationMs: Date.now() - startedAt,
      },
    };
  }

  try {
    client = new Client({
      url: ldapUrl,
      timeout: 5000,
      connectTimeout: 5000,
      tlsOptions: buildTlsOptions(),
    });

    // Bind v NetBIOS obliki (SHVE\<sAMAccountName>)
    await client.bind(`${netbiosDomain}\\${username}`, password);

    const { searchEntries } = await client.search(baseDn, {
      scope: "sub",
      filter: `(&(objectClass=user)(sAMAccountName=${escapeLdapFilter(username)}))`,
      attributes: ["displayName", "mail", "userPrincipalName", "memberOf"],
      sizeLimit: 1,
    });

    const entry = searchEntries[0];
    if (!entry) {
      const durationMs = Date.now() - startedAt;
      log.warn(
        { username, baseDn, ldapHost, durationMs },
        "LDAP bind succeeded but no Active Directory user entry was found in LDAP_BASE_DN",
      );
      return {
        ok: false,
        reason: "user_not_found_in_base_dn",
        diagnostics: {
          inputUsername: safeInputUsername,
          normalizedUsername: username,
          ldapHost,
          baseDn,
          durationMs,
        },
      };
    }

    let rawGroups: string[] = [];

    if (entry.memberOf) {
      rawGroups = Array.isArray(entry.memberOf)
        ? (entry.memberOf as string[])
        : [entry.memberOf as string];
    }

    // Izlušči samo čisto ime skupine (iz "CN=IT_Admins,OU=Groups,DC=..." vzamemo "IT_Admins")
    const groups = rawGroups.map((dn) => {
      const match = dn.match(/^CN=([^,]+)/i);
      return match ? match[1] : dn;
    });

    return {
      ok: true,
      user: {
        username,
        displayName: (entry.displayName as string) || username,
        email:
          (entry.mail as string) ||
          (entry.userPrincipalName as string) ||
          `${username}@butanplin.si`,
        groups,
      },
      diagnostics: {
        inputUsername: safeInputUsername,
        normalizedUsername: username,
        ldapHost,
        baseDn,
        durationMs: Date.now() - startedAt,
      },
    };
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    const errObj =
      error && typeof error === "object"
        ? (error as {
            code?: unknown;
            name?: unknown;
            message?: unknown;
          })
        : {};
    const ldapErrorCode =
      typeof errObj.code === "number" ? errObj.code : null;
    const ldapErrorName =
      typeof errObj.name === "string" ? errObj.name : null;
    const rawMessage =
      error instanceof Error
        ? error.message
        : typeof errObj.message === "string"
          ? errObj.message
          : String(error);
    const sanitizedMessage = rawMessage.replace(/\0/g, "").slice(0, 320);

    const { adCode, mapped } = parseAdErrorSubcode(sanitizedMessage);
    const isBindCredError =
      ldapErrorCode === 49 || ldapErrorName === "InvalidCredentialsError";

    const reason: LdapFailureReason = isBindCredError
      ? (mapped?.reason ?? "invalid_credentials")
      : "service_error";

    log.error(
      {
        err: error,
        username,
        ldapHost,
        baseDn,
        reason,
        adCode,
        adCodeDescription: mapped?.description ?? null,
        ldapErrorCode,
        ldapErrorName,
        durationMs,
      },
      "LDAP authentication error",
    );

    return {
      ok: false,
      reason,
      diagnostics: {
        inputUsername: safeInputUsername,
        normalizedUsername: username,
        ldapHost,
        baseDn,
        adCode,
        adCodeDescription: mapped?.description ?? null,
        ldapErrorCode,
        ldapErrorName,
        ldapMessage: sanitizedMessage,
        durationMs,
      },
    };
  } finally {
    if (client) {
      await client.unbind().catch(() => {});
    }
  }
}

export async function verifyLdapCredentials(
  inputUsername: string,
  password: string,
): Promise<LdapUser | null> {
  const result = await verifyLdapCredentialsDetailed(inputUsername, password);
  return result.ok ? result.user : null;
}

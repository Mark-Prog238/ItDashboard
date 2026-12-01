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

export async function verifyLdapCredentials(
  inputUsername: string,
  password: string,
): Promise<LdapUser | null> {
  if (!inputUsername?.trim() || !password) return null;

  let username = inputUsername.trim();
  if (username.includes("\\")) username = username.split("\\").pop() ?? "";
  if (username.includes("@")) username = username.split("@")[0] ?? "";

  if (!USERNAME_REGEX.test(username)) return null;

  // Privzete vrednosti omogočajo delovanje tudi v Docker kontejnerju, če .env ni posredovan prek env_file
  const netbiosDomain = process.env.LDAP_NETBIOS_DOMAIN;
  const ldapUrl = process.env.LDAP_URL;
  const baseDn = process.env.LDAP_BASE_DN;

  let client: Client | null = null;
  if (!netbiosDomain || !ldapUrl || !baseDn) {
    log.error(
      { netbiosDomain, ldapUrl, baseDn },
      "LDAP configuration is incomplete. Please set LDAP_NETBIOS_DOMAIN, LDAP_URL, and LDAP_BASE_DN in your environment.",
    );
    console.log(
      "LDAP configuration is incomplete. Please set LDAP_NETBIOS_DOMAIN, LDAP_URL, and LDAP_BASE_DN in your environment.",
    );
    return null;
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
      log.warn(
        { username, baseDn },
        "LDAP bind succeeded but no Active Directory user entry was found",
      );
      return null;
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
      username,
      displayName: (entry.displayName as string) || username,
      email:
        (entry.mail as string) ||
        (entry.userPrincipalName as string) ||
        `${username}@butanplin.si`,
      groups,
    };
  } catch (error) {
    log.error({ err: error, username }, "LDAP authentication error");
    return null;
  } finally {
    if (client) {
      await client.unbind().catch(() => {});
    }
  }
}

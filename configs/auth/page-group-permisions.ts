/**
 * Central Active Directory (AD) group RBAC configuration for Butan Plin IT Dashboard.
 *
 * How authorization works:
 * - On LDAP sign-in, the user's AD `memberOf` group CNs (Common Names, e.g. "SI_BP_SP_IT_O")
 *   are extracted and synced into PostgreSQL (`ad_user_groups`).
 * - Each permission key maps to an array of allowed AD group CNs.
 * - Matching uses OR semantics: if the signed-in user belongs to ANY group listed for a
 *   permission key, access is granted.
 * - View, Create, and Edit permissions are intentionally separated so IT admins can assign
 *   read-only access independently from row creation or row editing privileges.
 *
 * IMPORTANT: Existing group names for MOBILE_POS_DEVICES_VIEW, MOBILE_POS_USERS_VIEW, and
 * PRIMOPREDAJA_VIEW must remain unchanged to preserve existing AD assignments.
 */
export const PAGE_GROUP_PERMISSIONS = {
  // Mobile POS Devices
  MOBILE_POS_DEVICES_VIEW: ["SI_BP_S_DASHBOARD_MOBILE_POS_USERS_VIEW",],
  MOBILE_POS_DEVICES_CREATE: ["MOBILE_POS_DEVICES_CREATE"],
  MOBILE_POS_DEVICES_EDIT: ["SI_BP_SP_IT_O"],

  // Mobile POS Operators
  MOBILE_POS_USERS_VIEW: ["SI_BP_S_DASHBOARD_MOBILE_POS_USERS_VIEW"],
  MOBILE_POS_USERS_CREATE: ["SI_BP_S_DASHBOARD_MOBILE_POS_USERS_CREATE"],
  MOBILE_POS_USERS_EDIT: ["SI_BP_S_DASHBOARD_MOBILE_POS_USERS_EDIT"],

  // Primopredaja (Equipment Handover)
  PRIMOPREDAJA_VIEW: ["SI_BP_S_DASHBOARD_PRIMOPREDAJA_VIEW"],

  // Security Advisories & Services Status
  SECURITY_ADVISORIES_VIEW: ["SI_BP_S_DASHBOARD_SECURITY_ADVISORIES_VIEW"],
  SERVICES_STATUS_VIEW: ["SI_BP_S_DASHBOARD_SERVICES_STATUS_VIEW"],

  // Hyper-V Hosts & Virtual Servers Inventory
  HYPERV_VIEW: ["SI_BP_S_DASHBOARD_HYPERV_VIEW"],
  HYPERV_CREATE: ["SI_BP_S_DASHBOARD_HYPERV_CREATE"],
  HYPERV_EDIT: ["SI_BP_S_DASHBOARD_HYPERV_EDIT"],

  // Administration & Audit Logs
  ADMIN_LOGS_VIEW: ["SI_BP_S_DASHBOARD_ADMIN_LOGS_VIEW"],
} as const;

export type PagePermission = keyof typeof PAGE_GROUP_PERMISSIONS;

export interface PermissionMetadata {
  category: string;
  action: "view" | "create" | "edit";
  description: string;
}

export const PERMISSION_METADATA: Record<PagePermission, PermissionMetadata> = {
  MOBILE_POS_DEVICES_VIEW: {
    category: "Mobile POS",
    action: "view",
    description: "View POS units, online status, and VNC connectivity",
  },
  MOBILE_POS_DEVICES_CREATE: {
    category: "Mobile POS",
    action: "create",
    description: "Create new POS unit records",
  },
  MOBILE_POS_DEVICES_EDIT: {
    category: "Mobile POS",
    action: "edit",
    description: "Edit existing POS unit records",
  },
  MOBILE_POS_USERS_VIEW: {
    category: "Mobile POS",
    action: "view",
    description: "View POS operators",
  },
  MOBILE_POS_USERS_CREATE: {
    category: "Mobile POS",
    action: "create",
    description: "Create new POS operator records",
  },
  MOBILE_POS_USERS_EDIT: {
    category: "Mobile POS",
    action: "edit",
    description: "Edit existing POS operator records",
  },
  PRIMOPREDAJA_VIEW: {
    category: "Operations",
    action: "view",
    description: "Access Primopredaja equipment handover document generator",
  },
  SECURITY_ADVISORIES_VIEW: {
    category: "Security",
    action: "view",
    description: "View Ubuntu Security Notices and latest CVE/KEV exploits",
  },
  SERVICES_STATUS_VIEW: {
    category: "Security",
    action: "view",
    description: "View Microsoft and key external IT services operational status",
  },
  HYPERV_VIEW: {
    category: "Infrastructure",
    action: "view",
    description: "View Hyper-V host servers and virtual machine inventory",
  },
  HYPERV_CREATE: {
    category: "Infrastructure",
    action: "create",
    description: "Create Hyper-V host and virtual machine records",
  },
  HYPERV_EDIT: {
    category: "Infrastructure",
    action: "edit",
    description: "Edit Hyper-V host and virtual machine records",
  },
  ADMIN_LOGS_VIEW: {
    category: "Administration",
    action: "view",
    description: "View system audit logs at /admin/logs",
  },
};

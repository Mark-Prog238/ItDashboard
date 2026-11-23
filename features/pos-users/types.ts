export type PosUserId = string | number;

/**
 * Non-sensitive ValkirePosUser projection.
 * NEVER include `Password` in this type or in any SELECT query!
 */
export type Users = {
  ValkirePosUserID: PosUserId;
  ValkirePosUserCode?: number | null;
  NAVAgentNo?: string | null;
  NAVDriverNo?: string | null;
  FirstName: string | null;
  LastName: string | null;
  Email?: string | null;
  Phone?: string | null;
  Username: string | null;
  VAT: string | null;
  IsActive?: number | null;
  WebAccess?: number | null;
  LoginCount?: number | null;
  WebLoginCount?: number | null;
  LoginLastDate?: Date | string | null;
  SysCreatedDate?: Date | string | null;
  SysModifiedDate?: Date | string | null;
};

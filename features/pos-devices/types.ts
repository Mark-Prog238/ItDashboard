export type PosUnitId = string | number;

export type Devices = {
  ValkirePosUnitID: PosUnitId;
  ValkirePosUnitCode?: number | null;
  Name?: string | null;
  Description?: string | null;
  Vehicle?: string | null;
  VehicleType?: number | null;
  PosCurrentIPV4?: string | null;
  FiscBusinessPremiseID?: string | null;
  FiscElectronicDeviceID?: string | null;
  FiscInvoiceNo?: number | null;
  PosConnectStartLast?: Date | string | null;
  PosVersionApp?: string | null;
  PosOperationMode?: number | null;
  PosCurrentBatteryLevel?: number | null;
  PosConnectCount?: number | null;
  SysCreatedDate?: Date | string | null;
  SysModifiedDate?: Date | string | null;
};

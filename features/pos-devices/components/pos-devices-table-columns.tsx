import { createColumnHelper } from "@tanstack/react-table";
import { Activity, Monitor, Pencil } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { copyToClipboard } from "@/features/actions/actions-copy";
import {
  isValidIpv4Address,
  openVncViewer,
  pingDevice,
} from "@/features/pos-devices/functions/pos-devices-functions-pingVnc";
import { useDeviceDialog } from "@/features/pos-devices/stores/use-device-dialog";
import { DEFAULT_LOCALE, getIntlLocale } from "@/lib/i18n/config";
import { createTranslator, type Translator } from "@/lib/i18n/translate";
import { features, TableCheckbox } from "@/lib/table-features";
import type { Devices } from "../types";

const columnHelper = createColumnHelper<typeof features, Devices>();

function toTimestampMs(val: unknown): number {
  if (!val) return 0;
  const ms = val instanceof Date ? val.getTime() : new Date(String(val)).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

export function getDeviceColumns(options?: {
  canEdit?: boolean;
  t?: Translator;
  intlLocale?: string;
}) {
  const canEdit = options?.canEdit ?? true;
  const t = options?.t ?? createTranslator(DEFAULT_LOCALE);
  const intlLocale = options?.intlLocale ?? getIntlLocale(DEFAULT_LOCALE);

  const baseColumns = [
    columnHelper.display({
      id: "select",
      header: ({ table }) => (
        <div className="flex items-center justify-center px-1">
          <TableCheckbox
            checked={table.getIsAllPageRowsSelected()}
            indeterminate={table.getIsSomePageRowsSelected()}
            onChange={table.getToggleAllPageRowsSelectedHandler()}
            aria-label={t("posDevices.selectAllRows")}
          />
        </div>
      ),
      cell: ({ row }) => (
        <div className="flex items-center justify-center px-1">
          <TableCheckbox
            checked={row.getIsSelected()}
            disabled={!row.getCanSelect()}
            indeterminate={row.getIsSomeSelected()}
            onChange={row.getToggleSelectedHandler()}
            aria-label={t("posDevices.selectRow")}
          />
        </div>
      ),
      enableSorting: false,
    }),
    columnHelper.accessor("ValkirePosUnitID", {
      header: t("posDevices.colUnitId"),
      cell: ({ row }) => {
        const device = row.original;
        return copyToClipboard(device.ValkirePosUnitID ?? null);
      },
    }),
    columnHelper.accessor("Vehicle", {
      header: t("posDevices.colVehicle"),
      cell: ({ row }) => {
        const device = row.original;
        return copyToClipboard(device.Vehicle ?? null);
      },
    }),
    columnHelper.accessor("PosCurrentIPV4", {
      header: t("posDevices.colIp"),
      cell: ({ row }) => {
        const device = row.original;
        return copyToClipboard(device.PosCurrentIPV4 ?? null);
      },
    }),
    columnHelper.accessor("FiscBusinessPremiseID", {
      header: t("posDevices.colPremiseId"),
      cell: ({ row }) => {
        const device = row.original;
        return copyToClipboard(device.FiscBusinessPremiseID ?? null);
      },
    }),
    columnHelper.accessor("FiscElectronicDeviceID", {
      header: t("posDevices.colDeviceId"),
      cell: ({ row }) => {
        const device = row.original;
        return copyToClipboard(device.FiscElectronicDeviceID ?? null);
      },
    }),
    columnHelper.accessor("PosConnectStartLast", {
      header: t("posDevices.colLastConnection"),
      sortFn: (rowA, rowB, columnId) => {
        const a = toTimestampMs(rowA.getValue(columnId));
        const b = toTimestampMs(rowB.getValue(columnId));
        return a === b ? 0 : a > b ? 1 : -1;
      },
      cell: (info) => {
        const rawDate = info.getValue();
        if (!rawDate) {
          return <span className="text-muted-foreground select-none">—</span>;
        }
        const parsed = new Date(rawDate);
        if (Number.isNaN(parsed.getTime())) {
          return <span className="text-muted-foreground select-none">—</span>;
        }
        const dateTime = new Intl.DateTimeFormat(intlLocale, {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Europe/Ljubljana",
        }).format(parsed);
        return copyToClipboard(dateTime);
      },
    }),
    columnHelper.display({
      id: "ping",
      header: () => (
        <span className="text-xs font-medium">{t("posDevices.colVnc")}</span>
      ),
      cell: ({ row }) => {
        const device = row.original;
        const ip = device.PosCurrentIPV4?.trim() ?? "";
        const validIp = isValidIpv4Address(ip);

        return (
          <div className="flex items-center justify-end gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={!validIp}
              className="size-8 text-muted-foreground hover:text-foreground disabled:opacity-40"
              aria-label={
                validIp
                  ? t("posDevices.pingAria", { ip })
                  : t("posDevices.pingUnavailableAria")
              }
              title={
                validIp
                  ? t("posDevices.pingTooltip", { ip })
                  : t("posDevices.noActiveIpTooltip")
              }
              onClick={() => {
                if (!validIp) return;
                void pingDevice(ip);
              }}
            >
              <Activity className="size-4" />
              <span className="sr-only">
                {validIp
                  ? t("posDevices.pingAria", { ip })
                  : t("posDevices.pingUnavailableAria")}
              </span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!validIp}
              className="h-7 gap-1 px-2 text-xs disabled:opacity-40"
              aria-label={
                validIp
                  ? t("posDevices.openVncAria", { ip })
                  : t("posDevices.openVncUnavailableAria")
              }
              title={
                validIp
                  ? t("posDevices.openVncTooltip", { ip })
                  : t("posDevices.noActiveIpTooltip")
              }
              onClick={() => {
                if (!validIp) return;
                const launched = openVncViewer(
                  ip,
                  device.Vehicle ?? device.ValkirePosUnitID
                );
                if (launched) {
                  useDeviceDialog.getState().openVnc(device);
                }
              }}
            >
              <Monitor className="size-3.5" />
              <span>{t("posDevices.openVncBtn")}</span>
            </Button>
          </div>
        );
      },
      enableSorting: false,
    }),
  ];

  if (canEdit) {
    baseColumns.push(
      columnHelper.display({
        id: "actions",
        header: () => <span className="sr-only">{t("common.actions")}</span>,
        cell: ({ row }) => {
          const device = row.original;
          const editLabel = t("posDevices.editRowAria", {
            id: device.ValkirePosUnitID,
          });
          return (
            <div className="flex items-center justify-end">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 text-muted-foreground hover:text-foreground"
                aria-label={editLabel}
                onClick={() => useDeviceDialog.getState().openEdit(device)}
              >
                <Pencil className="size-4" />
                <span className="sr-only">{editLabel}</span>
              </Button>
            </div>
          );
        },
        enableSorting: false,
      })
    );
  }

  return columnHelper.columns(baseColumns);
}

export const columns = getDeviceColumns({ canEdit: true });

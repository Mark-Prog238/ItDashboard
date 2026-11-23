import { createColumnHelper } from "@tanstack/react-table";
import { Activity, Monitor, Pencil } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { copyToClipboard } from "@/features/actions/actions-copy";
import {
  openVncViewer,
  pingDevice,
} from "@/features/pos-devices/functions/pos-devices-functions-pingVnc";
import { useDeviceDialog } from "@/features/pos-devices/stores/use-device-dialog";
import { features, TableCheckbox } from "@/lib/table-features";
import type { Devices } from "../types";

const columnHelper = createColumnHelper<typeof features, Devices>();

export function getDeviceColumns(options?: { canEdit?: boolean }) {
  const canEdit = options?.canEdit ?? true;

  const baseColumns = [
    columnHelper.display({
      id: "select",
      header: ({ table }) => (
        <div className="flex items-center justify-center px-1">
          <TableCheckbox
            checked={table.getIsAllPageRowsSelected()}
            indeterminate={table.getIsSomePageRowsSelected()}
            onChange={table.getToggleAllPageRowsSelectedHandler()}
            aria-label="Izberi vse vrstice"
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
            aria-label="Izberi vrstico"
          />
        </div>
      ),
      enableSorting: false,
    }),
    columnHelper.accessor("ValkirePosUnitID", {
      header: "ValkirePosUnitID",
      cell: ({ row }) => {
        const device = row.original;
        return copyToClipboard(device.ValkirePosUnitID ?? null);
      },
    }),
    columnHelper.accessor("Vehicle", {
      header: "Vehicle",
      cell: ({ row }) => {
        const device = row.original;
        return copyToClipboard(device.Vehicle ?? null);
      },
    }),
    columnHelper.accessor("PosCurrentIPV4", {
      header: "PosCurrentIPV4",
      cell: ({ row }) => {
        const device = row.original;
        return copyToClipboard(device.PosCurrentIPV4 ?? null);
      },
    }),
    columnHelper.accessor("FiscBusinessPremiseID", {
      header: "FiscBusinessPremiseID",
      cell: ({ row }) => {
        const device = row.original;
        return copyToClipboard(device.FiscBusinessPremiseID ?? null);
      },
    }),
    columnHelper.accessor("FiscElectronicDeviceID", {
      header: "FiscElectronicDeviceID",
      cell: ({ row }) => {
        const device = row.original;
        return copyToClipboard(device.FiscElectronicDeviceID ?? null);
      },
    }),
    columnHelper.accessor("PosConnectStartLast", {
      header: "Last Connection",
      cell: (info) => {
        const rawDate = info.getValue();
        if (!rawDate) {
          return <span className="text-muted-foreground select-none">—</span>;
        }
        const parsed = new Date(rawDate);
        if (Number.isNaN(parsed.getTime())) {
          return <span className="text-muted-foreground select-none">—</span>;
        }
        const dateTime = new Intl.DateTimeFormat("sl-SI", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }).format(parsed);
        return copyToClipboard(dateTime);
      },
    }),
    columnHelper.display({
      id: "ping",
      header: () => <span className="text-xs font-medium">VNC</span>,
      cell: ({ row }) => {
        const device = row.original;
        const ip = device.PosCurrentIPV4?.trim() ?? "";

        return (
          <div className="flex items-center justify-end gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={!device.PosCurrentIPV4 || ip.length === 0}
              className="size-8 text-muted-foreground hover:text-foreground disabled:opacity-40"
              aria-label={ip ? `Ping ${ip}` : "Ping unavailable (no IPv4)"}
              title={ip ? `Ping VNC (${ip}:5900)` : "No active IPv4"}
              onClick={() => {
                if (!device.PosCurrentIPV4) return;
                void pingDevice(device.PosCurrentIPV4);
              }}
            >
              <Activity className="size-4" />
              <span className="sr-only">
                {ip ? `Ping ${ip}` : "Ping unavailable"}
              </span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!device.PosCurrentIPV4 || ip.length === 0}
              className="h-7 gap-1 px-2 text-xs disabled:opacity-40"
              aria-label={
                ip ? `Open VNC ${ip}` : "Open VNC unavailable (no IPv4)"
              }
              title={ip ? `Open VNC (${ip}:5900)` : "No active IPv4"}
              onClick={() => {
                if (!device.PosCurrentIPV4) return;
                useDeviceDialog.getState().openVnc(device);
                openVncViewer(
                  device.PosCurrentIPV4,
                  device.Vehicle ?? device.ValkirePosUnitID
                );
              }}
            >
              <Monitor className="size-3.5" />
              <span>Open VNC</span>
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
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => {
          const device = row.original;
          return (
            <div className="flex items-center justify-end">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 text-muted-foreground hover:text-foreground"
                aria-label={`Uredi ${device.ValkirePosUnitID}`}
                onClick={() => useDeviceDialog.getState().openEdit(device)}
              >
                <Pencil className="size-4" />
                <span className="sr-only">
                  Uredi {device.ValkirePosUnitID}
                </span>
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

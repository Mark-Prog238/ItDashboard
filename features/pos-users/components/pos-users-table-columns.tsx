import { createColumnHelper } from "@tanstack/react-table";
import { Pencil } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { copyToClipboard } from "@/features/actions/actions-copy";
import { useUserDialog } from "@/features/pos-users/stores/use-user-dialog";
import { features, TableCheckbox } from "@/lib/table-features";
import type { Users } from "../types";

export const columnHelper = createColumnHelper<typeof features, Users>();

export function getUserColumns(options?: { canEdit?: boolean }) {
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
    columnHelper.accessor((row) => String(row.ValkirePosUserID ?? ""), {
      id: "ValkirePosUserID",
      header: "USER ID",
      cell: ({ row }) => {
        const users = row.original;
        return copyToClipboard(users.ValkirePosUserID ?? null);
      },
    }),
    columnHelper.accessor((row) => row.FirstName ?? "", {
      id: "FirstName",
      header: "First Name",
      cell: ({ row }) => {
        const users = row.original;
        const val = users.FirstName ?? null;
        return copyToClipboard(val);
      },
    }),
    columnHelper.accessor((row) => row.LastName ?? "", {
      id: "LastName",
      header: "Last Name",
      cell: ({ row }) => {
        const users = row.original;
        const val = users.LastName ?? null;
        return copyToClipboard(val);
      },
    }),
    columnHelper.accessor((row) => row.Username ?? "", {
      id: "Username",
      header: "Username",
      cell: ({ row }) => {
        const users = row.original;
        const val = users.Username ?? null;
        return copyToClipboard(val);
      },
    }),
    columnHelper.accessor((row) => row.VAT ?? "", {
      id: "VAT",
      header: "VAT",
      cell: ({ row }) => {
        const users = row.original;
        const val = users.VAT ?? null;
        return copyToClipboard(val);
      },
    }),
  ];

  if (canEdit) {
    baseColumns.push(
      columnHelper.display({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => {
          const user = row.original;
          return (
            <div className="flex items-center justify-end">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 text-muted-foreground hover:text-foreground"
                aria-label={`Uredi ${user.ValkirePosUserID}`}
                onClick={() => useUserDialog.getState().openEdit(user)}
              >
                <Pencil className="size-4" />
                <span className="sr-only">Uredi {user.ValkirePosUserID}</span>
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

export const columns = getUserColumns({ canEdit: true });

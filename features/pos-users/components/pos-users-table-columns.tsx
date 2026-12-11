import { createColumnHelper } from "@tanstack/react-table";
import { Pencil } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { copyToClipboard } from "@/features/actions/actions-copy";
import { useUserDialog } from "@/features/pos-users/stores/use-user-dialog";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";
import { createTranslator, type Translator } from "@/lib/i18n/translate";
import { features, TableCheckbox } from "@/lib/table-features";
import type { Users } from "../types";

export const columnHelper = createColumnHelper<typeof features, Users>();

export function getUserColumns(options?: {
  canEdit?: boolean;
  t?: Translator;
}) {
  const canEdit = options?.canEdit ?? true;
  const t = options?.t ?? createTranslator(DEFAULT_LOCALE);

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
    columnHelper.accessor((row) => String(row.ValkirePosUserID ?? ""), {
      id: "ValkirePosUserID",
      header: t("posUsers.colUserId"),
      cell: ({ row }) => {
        const users = row.original;
        return copyToClipboard(users.ValkirePosUserID ?? null);
      },
    }),
    columnHelper.accessor((row) => row.FirstName ?? "", {
      id: "FirstName",
      header: t("posUsers.colFirstName"),
      cell: ({ row }) => {
        const users = row.original;
        const val = users.FirstName ?? null;
        return copyToClipboard(val);
      },
    }),
    columnHelper.accessor((row) => row.LastName ?? "", {
      id: "LastName",
      header: t("posUsers.colLastName"),
      cell: ({ row }) => {
        const users = row.original;
        const val = users.LastName ?? null;
        return copyToClipboard(val);
      },
    }),
    columnHelper.accessor((row) => row.Username ?? "", {
      id: "Username",
      header: t("posUsers.colUsername"),
      cell: ({ row }) => {
        const users = row.original;
        const val = users.Username ?? null;
        return copyToClipboard(val);
      },
    }),
    columnHelper.accessor((row) => row.VAT ?? "", {
      id: "VAT",
      header: t("posUsers.colVat"),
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
        header: () => <span className="sr-only">{t("common.actions")}</span>,
        cell: ({ row }) => {
          const user = row.original;
          const editLabel = t("posUsers.editRowAria", {
            id: user.ValkirePosUserID,
          });
          return (
            <div className="flex items-center justify-end">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 text-muted-foreground hover:text-foreground"
                aria-label={editLabel}
                onClick={() => useUserDialog.getState().openEdit(user)}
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

export const columns = getUserColumns({ canEdit: true });

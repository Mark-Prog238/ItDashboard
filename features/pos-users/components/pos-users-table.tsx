"use client";

import * as React from "react";
import { useTable } from "@tanstack/react-table";
import { useDebouncedCallback } from "@tanstack/react-pacer/debouncer";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CirclePlus,
  Search,
  Sheet,
} from "lucide-react";
import { FadeIn } from "@/components/motion/motion-primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TablePaginationFooter } from "@/features/tables/table-footer";
import { useTranslations } from "@/lib/i18n/client";
import { exportToCsv, features } from "@/lib/table-features";
import { useUserDialog } from "../stores/use-user-dialog";
import type { Users } from "../types";
import PosUsersEditRowForm from "./pos-users-edit-row-form";
import { getUserColumns } from "./pos-users-table-columns";

export default function UsersTable({
  data,
  canCreate = false,
  canEdit = false,
}: {
  data: Users[];
  canCreate?: boolean;
  canEdit?: boolean;
}) {
  const t = useTranslations();

  React.useEffect(() => {
    return () => {
      useUserDialog.getState().reset();
    };
  }, []);

  const tableColumns = React.useMemo(
    () => getUserColumns({ canEdit, t }),
    [canEdit, t]
  );

  const table = useTable(
    {
      debugTable: false,
      features,
      columns: tableColumns,
      data,
      getRowId: (row) => String(row.ValkirePosUserID),
      globalFilterFn: "includesString",
    },
    (state) => state
  );

  const onSearchChange = useDebouncedCallback(
    (val: string) => table.setGlobalFilter(val),
    { wait: 300 }
  );

  return (
    <FadeIn className="space-y-4">
      {canCreate || canEdit ? <PosUsersEditRowForm /> : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex h-9 w-full max-w-sm items-center gap-2 rounded-md border border-input bg-background px-3 shadow-xs focus-within:ring-1 focus-within:ring-ring">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <Input
            aria-label={t("posUsers.searchAria")}
            defaultValue={table.state.globalFilter ?? ""}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t("posUsers.searchPlaceholder")}
            className="h-full border-0 bg-transparent p-0 shadow-none focus-visible:ring-0 dark:bg-transparent"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="default"
            onClick={() => exportToCsv(table, "pos-users.csv")}
          >
            <Sheet className="size-4" />
            <span>{t("common.exportCsv")}</span>
          </Button>
          {canCreate ? (
            <Button
              type="button"
              variant="default"
              size="default"
              onClick={() => useUserDialog.getState().openCreate()}
            >
              <CirclePlus className="size-4" />
              <span>{t("posUsers.addOperator")}</span>
            </Button>
          ) : null}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card shadow-xs">
        <Table>
          <TableHeader className="bg-muted/40">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const sorted = header.column.getIsSorted();
                  const Icon =
                    sorted === "asc"
                      ? ArrowUp
                      : sorted === "desc"
                        ? ArrowDown
                        : ArrowUpDown;

                  return (
                    <TableHead
                      key={header.id}
                      colSpan={header.colSpan}
                      className="px-4 text-xs font-medium text-muted-foreground"
                    >
                      {header.isPlaceholder ? null : header.column.getCanSort() ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="-ml-3 h-8 text-xs font-medium text-muted-foreground hover:text-foreground data-[state=open]:bg-accent"
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          <table.FlexRender header={header} />
                          <Icon className="ml-1.5 size-3.5 text-muted-foreground" />
                        </Button>
                      ) : (
                        <span className="text-xs font-medium">
                          <table.FlexRender header={header} />
                        </span>
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={tableColumns.length}
                  className="h-24 text-center text-muted-foreground"
                >
                  {t("common.noResults")}
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  className="transition-colors hover:bg-muted/40"
                >
                  {row.getAllCells().map((cell) => (
                    <TableCell
                      key={cell.id}
                      className="px-4 py-2.5 tabular-nums"
                    >
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      <TablePaginationFooter table={table} />
    </FadeIn>
  );
}

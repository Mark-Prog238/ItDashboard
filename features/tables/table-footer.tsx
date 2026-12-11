"use client";

import type { ReactTable, RowData } from "@tanstack/react-table";
import type { features } from "@/lib/table-features";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLocale } from "@/lib/i18n/client";

interface TablePaginationFooterProps<TData extends RowData> {
  table: ReactTable<typeof features, TData>;
}

const STANDARD_PAGE_SIZES = [10, 20, 30, 40, 50] as const;

export function TablePaginationFooter<TData extends RowData>({
  table,
}: TablePaginationFooterProps<TData>) {
  const { t, intlLocale } = useLocale();
  const { pageIndex, pageSize } = table.state.pagination;
  const filteredCount = table.getPrePaginatedRowModel().rows.length;
  const totalCount = table.options.data.length;

  const isStandardSize = (STANDARD_PAGE_SIZES as readonly number[]).includes(
    pageSize
  );
  const selectValue = isStandardSize ? String(pageSize) : "all";

  const rawPageCount = table.getPageCount();
  const pageCount =
    Number.isFinite(rawPageCount) && rawPageCount > 0 ? rawPageCount : 1;

  const pageSizeItems: Record<string, string> = {
    "10": "10",
    "20": "20",
    "30": "30",
    "40": "40",
    "50": "50",
    all: t("common.all"),
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 px-1 pt-1">
      <div className="text-sm text-muted-foreground tabular-nums">
        {t("common.rowsOf", {
          selected: filteredCount.toLocaleString(intlLocale),
          total: totalCount.toLocaleString(intlLocale),
        })}
      </div>
      <div className="flex flex-wrap items-center gap-4 sm:gap-6 lg:gap-8">
        <div className="flex items-center gap-2">
          <p className="text-sm font-medium">{t("common.rowsPerPage")}</p>
          <Select
            items={pageSizeItems}
            value={selectValue}
            onValueChange={(value) => {
              if (!value) return;
              if (value === "all") {
                const allRowsCount = Math.max(
                  50,
                  table.getPrePaginatedRowModel().rows.length,
                  table.options.data.length,
                  10000
                );
                table.setPageSize(allRowsCount);
                return;
              }
              const nextSize = Number(value);
              if (Number.isFinite(nextSize) && nextSize > 0) {
                table.setPageSize(nextSize);
              }
            }}
          >
            <SelectTrigger
              size="sm"
              className="w-20 tabular-nums"
              aria-label={t("common.rowsPerPage")}
            >
              <SelectValue>
                {(val: string | null) =>
                  val === "all" ? t("common.all") : (val ?? String(pageSize))
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent side="top">
              {STANDARD_PAGE_SIZES.map((size) => (
                <SelectItem key={size} value={`${size}`}>
                  {size}
                </SelectItem>
              ))}
              <SelectItem value="all">{t("common.all")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex min-w-24 items-center justify-center text-sm font-medium tabular-nums">
          {t("common.pageOf", {
            current: pageIndex + 1,
            total: pageCount,
          })}
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="hidden size-8 lg:flex"
            onClick={() => table.firstPage()}
            disabled={!table.getCanPreviousPage()}
            aria-label={t("common.firstPage")}
          >
            <span className="sr-only">{t("common.firstPage")}</span>
            <ChevronsLeft />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-8"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
            aria-label={t("common.previousPage")}
          >
            <span className="sr-only">{t("common.previousPage")}</span>
            <ChevronLeft />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-8"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
            aria-label={t("common.nextPage")}
          >
            <span className="sr-only">{t("common.nextPage")}</span>
            <ChevronRight />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="hidden size-8 lg:flex"
            onClick={() => table.lastPage()}
            disabled={!table.getCanLastPage()}
            aria-label={t("common.lastPage")}
          >
            <span className="sr-only">{t("common.lastPage")}</span>
            <ChevronsRight />
          </Button>
        </div>
      </div>
    </div>
  );
}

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

interface TablePaginationFooterProps<TData extends RowData> {
  table: ReactTable<typeof features, TData>;
}

const STANDARD_PAGE_SIZES = [10, 20, 30, 40, 50] as const;

const PAGE_SIZE_ITEMS: Record<string, string> = {
  "10": "10",
  "20": "20",
  "30": "30",
  "40": "40",
  "50": "50",
  all: "All",
};

export function TablePaginationFooter<TData extends RowData>({
  table,
}: TablePaginationFooterProps<TData>) {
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

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 px-1 pt-1">
      <div className="text-sm text-muted-foreground tabular-nums">
        {filteredCount.toLocaleString()} of {totalCount.toLocaleString()} rows
      </div>
      <div className="flex flex-wrap items-center gap-4 sm:gap-6 lg:gap-8">
        <div className="flex items-center gap-2">
          <p className="text-sm font-medium">Rows per page</p>
          <Select
            items={PAGE_SIZE_ITEMS}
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
              aria-label="Rows per page"
            >
              <SelectValue>
                {(val: string | null) =>
                  val === "all" ? "All" : (val ?? String(pageSize))
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent side="top">
              {STANDARD_PAGE_SIZES.map((size) => (
                <SelectItem key={size} value={`${size}`}>
                  {size}
                </SelectItem>
              ))}
              <SelectItem value="all">All</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex min-w-24 items-center justify-center text-sm font-medium tabular-nums">
          Page {pageIndex + 1} of {pageCount}
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="hidden size-8 lg:flex"
            onClick={() => table.firstPage()}
            disabled={!table.getCanPreviousPage()}
            aria-label="Go to first page"
          >
            <span className="sr-only">Go to first page</span>
            <ChevronsLeft />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-8"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
            aria-label="Go to previous page"
          >
            <span className="sr-only">Go to previous page</span>
            <ChevronLeft />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-8"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
            aria-label="Go to next page"
          >
            <span className="sr-only">Go to next page</span>
            <ChevronRight />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="hidden size-8 lg:flex"
            onClick={() => table.lastPage()}
            disabled={!table.getCanLastPage()}
            aria-label="Go to last page"
          >
            <span className="sr-only">Go to last page</span>
            <ChevronsRight />
          </Button>
        </div>
      </div>
    </div>
  );
}

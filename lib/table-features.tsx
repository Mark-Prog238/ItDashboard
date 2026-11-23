"use client";

import {
  columnFilteringFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_text,
  tableFeatures,
} from "@tanstack/react-table";
import * as React from "react";
import { toast } from "@/components/ui/toast";

export const features = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  columnFilteringFeature,
  globalFilteringFeature,
  rowSelectionFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  filteredRowModel: createFilteredRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    text: sortFn_text,
  },
  filterFns: {
    includesString: filterFn_includesString,
  },
});

export function TableCheckbox({
  indeterminate,
  className = "",
  ...rest
}: { indeterminate?: boolean } & React.InputHTMLAttributes<HTMLInputElement>) {
  const ref = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (ref.current && typeof indeterminate === "boolean") {
      ref.current.indeterminate = !rest.checked && indeterminate;
    }
  }, [indeterminate, rest.checked]);

  return (
    <input
      type="checkbox"
      ref={ref}
      className={`size-4 cursor-pointer rounded border-input text-primary accent-primary transition-all ${className}`}
      {...rest}
    />
  );
}

const CSV_FORMULA_PREFIX_RE = /^[\s\u0000]*[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection prefixes (=, +, -, @, \t, \r)
 * and escapes double quotes before wrapping the cell in quotes.
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '""';
  }
  let raw: string;
  if (value instanceof Date) {
    raw = Number.isNaN(value.getTime()) ? "" : value.toISOString();
  } else {
    raw = String(value);
  }
  const neutralized = CSV_FORMULA_PREFIX_RE.test(raw) ? `'${raw}` : raw;
  const escaped = neutralized.replace(/"/g, '""');
  return `"${escaped}"`;
}

interface ExportableTable<TData> {
  getSelectedRowModel: () => { rows: Array<{ original: TData }> };
  getPrePaginatedRowModel: () => { rows: Array<{ original: TData }> };
}

export function exportToCsv<TData extends Record<string, unknown>>(
  table: ExportableTable<TData>,
  filename = "export.csv"
) {
  const selectedRows = table.getSelectedRowModel().rows;
  const rowsToExport =
    selectedRows.length > 0
      ? selectedRows
      : table.getPrePaginatedRowModel().rows;

  if (rowsToExport.length === 0) {
    toast.add({
      title: "Izvoz ni mogoč",
      description: "Ni podatkov za izvoz.",
      type: "warning",
    });
    return;
  }

  const dataObjects = rowsToExport.map((row) => row.original);
  const headers = Object.keys(dataObjects[0] ?? {});

  const csvContent = [
    headers.map((header) => escapeCsvCell(header)).join(";"),
    ...dataObjects.map((row) =>
      headers.map((header) => escapeCsvCell(row[header])).join(";")
    ),
  ].join("\r\n");

  const blob = new Blob(["\uFEFF" + csvContent], {
    type: "text/csv;charset=utf-8;",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  toast.add({
    title: "CSV izvožen",
    description: `Izvoženih vrstic: ${rowsToExport.length}`,
    type: "success",
  });
}

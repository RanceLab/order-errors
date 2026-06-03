"use client";

import Link from "next/link";
import {
  type ColDef,
  type FilterChangedEvent,
  type GridApi,
  type GridState,
  type GridReadyEvent,
  type ICellRendererParams,
  type ModelUpdatedEvent,
  type StateUpdatedEvent,
  type ValueFormatterParams,
  type ValueGetterParams,
  themeQuartz,
} from "ag-grid-community";
import {
  AllEnterpriseModule,
  LicenseManager,
  ModuleRegistry,
} from "ag-grid-enterprise";
import { AgGridReact } from "ag-grid-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  allExpanded,
  defaultStyles,
  JsonView,
} from "react-json-view-lite";

import type {
  LegacyTempOrderIssue,
  LegacyTempOrderIssuesResponse,
} from "@/lib/orders";
import {
  daysToFetchCookieName,
  gridStateCookieName,
  ignoredOrdersDaysToFetchCookieName,
  ignoredOrdersGridStateCookieName,
  stateCookieMaxAge,
} from "@/lib/order-table-state";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

const agGridLicenseKey = process.env.NEXT_PUBLIC_AG_GRID_LICENSE_KEY;

if (agGridLicenseKey) {
  LicenseManager.setLicenseKey(agGridLicenseKey);
}

ModuleRegistry.registerModules([AllEnterpriseModule]);

const dateTimeFormatter = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

function formatCellValue(value: unknown) {
  if (value == null || value === "") {
    return "None";
  }

  if (typeof value === "object") {
    return JSON.stringify(value);
  }

  return String(value);
}

function getJsonViewerData(value: unknown) {
  if (value == null) {
    return { value: null };
  }

  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);

      if (parsed !== null && typeof parsed === "object") {
        return parsed;
      }

      return { value: parsed };
    } catch {
      return { value };
    }
  }

  if (typeof value === "object") {
    return value;
  }

  return { value };
}

function stringifyJsonColumnValue(value: unknown) {
  if (value == null || value === "") {
    return "";
  }

  return JSON.stringify(getJsonViewerData(value));
}

const orderGridTheme = themeQuartz.withParams({
  accentColor: "#171717",
  backgroundColor: "#ffffff",
  borderColor: "#e4e4e7",
  browserColorScheme: "light",
  cellTextColor: "#18181b",
  fontFamily: "var(--font-geist-sans), Arial, Helvetica, sans-serif",
  foregroundColor: "#18181b",
  headerBackgroundColor: "#f4f4f5",
  headerTextColor: "#71717a",
  oddRowBackgroundColor: "#fafafa",
});

const defaultColumnDefinition: ColDef<LegacyTempOrderIssue> = {
  filter: true,
  resizable: true,
  sortable: true,
};

type DetailGridRow = Record<string, unknown>;

const detailGridDefaultColumnDefinition: ColDef<DetailGridRow> = {
  filter: true,
  resizable: true,
  sortable: true,
  wrapText: true,
  autoHeight: true,
};

function saveGridState(cookieName: string, state: GridState) {
  document.cookie = `${cookieName}=${encodeURIComponent(
    JSON.stringify(state),
  )}; path=/; max-age=${stateCookieMaxAge}; samesite=lax`;
}

function deleteSavedGridState(cookieName: string) {
  document.cookie = `${cookieName}=; path=/; max-age=0; samesite=lax`;
}

function saveDaysToFetch(cookieName: string, daysToFetch: number) {
  document.cookie = `${cookieName}=${encodeURIComponent(
    String(daysToFetch),
  )}; path=/; max-age=${stateCookieMaxAge}; samesite=lax`;
}

function getColumnDefinitionId(column: ColDef<LegacyTempOrderIssue>) {
  return column.colId ?? column.field;
}

function getObjectProperty(value: unknown, key: string) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }

  return Object.entries(value).find(([entryKey]) => entryKey === key)?.[1];
}

function getObjectEntries(value: unknown) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return [];
  }

  return Object.entries(value);
}

function getFlattenedObjectEntries(
  value: unknown,
  parentKey = "",
): [string, unknown][] {
  const entries = getObjectEntries(value);

  return entries.flatMap(([key, nestedValue]) => {
    const nestedKey = parentKey ? `${parentKey}_${key}` : key;

    if (
      nestedValue !== null &&
      typeof nestedValue === "object" &&
      !Array.isArray(nestedValue)
    ) {
      return getFlattenedObjectEntries(nestedValue, nestedKey);
    }

    return [[nestedKey, nestedValue]];
  });
}

function getOrderData(value: unknown) {
  return getObjectProperty(getJsonViewerData(value), "orderData");
}

function getCustomerData(value: unknown) {
  return getObjectProperty(getJsonViewerData(value), "customerData");
}

function getOrderItems(value: unknown) {
  const orderData = getOrderData(value);
  const items = getObjectProperty(orderData, "items");

  if (Array.isArray(items)) {
    return items;
  }

  return [];
}

function getOrderPayments(value: unknown) {
  const orderData = getOrderData(value);
  const payment = getObjectProperty(orderData, "payment");

  if (Array.isArray(payment)) {
    return payment;
  }

  return [];
}

function getObjectArrayColumnIds(items: unknown[]) {
  const columnIds = new Set<string>();

  for (const item of items) {
    if (item !== null && typeof item === "object" && !Array.isArray(item)) {
      for (const key of Object.keys(item)) {
        columnIds.add(key);
      }
    }
  }

  return Array.from(columnIds);
}

function getReadableLabel(value: string) {
  return value
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatDetailValue(value: unknown) {
  if (value !== null && typeof value === "object") {
    return JSON.stringify(value);
  }

  return formatCellValue(value);
}

function KeyValueBadges({ value }: { value: unknown }) {
  const entries = getFlattenedObjectEntries(value);

  if (entries.length === 0) {
    return <div className="text-sm text-muted-foreground">No data.</div>;
  }

  return (
    <div className="flex max-w-full flex-wrap gap-2 overflow-x-hidden">
      {entries.map(([key, value]) => (
        <div
          className="min-w-0 max-w-full rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs"
          key={key}
        >
          <div className="font-medium text-zinc-500">{getReadableLabel(key)}</div>
          <div className="mt-1 min-w-0 whitespace-normal break-words text-zinc-950">
            {formatDetailValue(value)}
          </div>
        </div>
      ))}
    </div>
  );
}

function getDetailGridRows(items: unknown[]) {
  const rows: DetailGridRow[] = [];

  for (const item of items) {
    if (item !== null && typeof item === "object" && !Array.isArray(item)) {
      rows.push(Object.fromEntries(Object.entries(item)));
    }
  }

  return rows;
}

function DetailGrid({
  columnDefs,
  emptyMessage,
  rowData,
}: {
  columnDefs: ColDef<DetailGridRow>[];
  emptyMessage: string;
  rowData: DetailGridRow[];
}) {
  if (rowData.length === 0 || columnDefs.length === 0) {
    return <div className="text-sm text-muted-foreground">{emptyMessage}</div>;
  }

  return (
    <AgGridReact<DetailGridRow>
      cellSelection
      columnDefs={columnDefs}
      defaultColDef={detailGridDefaultColumnDefinition}
      domLayout="autoHeight"
      rowData={rowData}
      suppressNoRowsOverlay
      theme={orderGridTheme}
      tooltipShowDelay={200}
    />
  );
}

function NestedArrayHtmlTable({ value }: { value: unknown }) {
  if (!Array.isArray(value) || value.length === 0) {
    return <span className="text-muted-foreground">None</span>;
  }

  const columnIds = getObjectArrayColumnIds(value);

  if (columnIds.length === 0) {
    return <span>{formatDetailValue(value)}</span>;
  }

  return (
    <table className="w-full min-w-0 border-collapse text-xs">
      <thead>
        <tr>
          {columnIds.map((columnId) => (
            <th
              className="border-b border-zinc-200 px-2 py-1 text-left font-medium text-zinc-500"
              key={columnId}
            >
              {getReadableLabel(columnId)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {value.map((item, index) => (
          <tr key={index}>
            {columnIds.map((columnId) => (
              <td
                className="max-w-64 break-words border-b border-zinc-100 px-2 py-1 align-top text-zinc-950"
                key={columnId}
              >
                {formatDetailValue(getObjectProperty(item, columnId))}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function OrderItemsGrid({ value }: { value: unknown }) {
  const items = getOrderItems(value);
  const rowData = getDetailGridRows(items);
  const columnIds = getObjectArrayColumnIds(items);
  const columnDefs: ColDef<DetailGridRow>[] = columnIds.map((columnId) => ({
    colId: columnId,
    headerName: getReadableLabel(columnId),
    minWidth:
      columnId === "charges" ||
      columnId === "options_to_add" ||
      columnId === "options_to_remove"
        ? 320
        : 140,
    valueGetter: ({ data }: ValueGetterParams<DetailGridRow>) =>
      getObjectProperty(data, columnId),
    cellRenderer:
      columnId === "charges" ||
      columnId === "options_to_add" ||
      columnId === "options_to_remove"
        ? ({ value }: ICellRendererParams<DetailGridRow, unknown>) => (
            <NestedArrayHtmlTable value={value} />
          )
        : undefined,
    valueFormatter:
      columnId === "charges" ||
      columnId === "options_to_add" ||
      columnId === "options_to_remove"
        ? undefined
        : ({ value }: ValueFormatterParams<DetailGridRow, unknown>) =>
            formatDetailValue(value),
  }));

  return (
    <DetailGrid
      columnDefs={columnDefs}
      emptyMessage="No order items."
      rowData={rowData}
    />
  );
}

function PaymentBadges({ value }: { value: unknown }) {
  const payments = getOrderPayments(value);

  if (payments.length === 0) {
    return <div className="text-sm text-muted-foreground">No payment.</div>;
  }

  return <KeyValueBadges value={payments[0]} />;
}

function OrderDetailsPanel({
  data,
}: ICellRendererParams<LegacyTempOrderIssue>) {
  if (!data) {
    return null;
  }

  const orderData = getOrderData(data.orderJson);
  const store = getObjectProperty(orderData, "store");
  const details = getObjectProperty(orderData, "details");
  const customerData = getCustomerData(data.orderJson);

  return (
    <div className="h-[620px] overflow-auto bg-white px-5 py-4 text-zinc-950">
      <div className="grid gap-6">
        <div className="grid gap-6">
          <section>
            <h3 className="mb-3 text-sm font-semibold">Store</h3>
            <KeyValueBadges value={store} />
          </section>
          <section>
            <h3 className="mb-3 text-sm font-semibold">Order Details</h3>
            <KeyValueBadges value={details} />
          </section>
        </div>
        <section>
          <h3 className="mb-3 text-sm font-semibold">Customer Data</h3>
          <KeyValueBadges value={customerData} />
        </section>
        <section>
          <h3 className="mb-3 text-sm font-semibold">Payment</h3>
          <PaymentBadges value={data.orderJson} />
        </section>
        <section>
          <h3 className="mb-3 text-sm font-semibold">Order Items</h3>
          <OrderItemsGrid value={data.orderJson} />
        </section>
        <section>
          <h3 className="mb-3 text-sm font-semibold">Payment Details</h3>
          <KeyValueBadges value={getJsonViewerData(data.paymentDetails)} />
        </section>
      </div>
    </div>
  );
}

type LegacyTempOrdersGridProps = {
  title: string;
  ignored?: boolean;
  initialDaysToFetch: number;
  initialGridState?: GridState;
  gridStateCookieName?: string;
  daysToFetchCookieName?: string;
  ignoredOrdersHref?: string;
  allOrdersLookupHref?: string;
  orderActionLabel?: string;
  onOrderAction?: (order: LegacyTempOrderIssue) => void;
  autoHeight?: boolean;
  searchOnly?: boolean;
};

function LegacyTempOrdersGrid({
  title,
  ignored = false,
  initialDaysToFetch,
  initialGridState,
  gridStateCookieName,
  daysToFetchCookieName,
  ignoredOrdersHref,
  allOrdersLookupHref,
  orderActionLabel,
  onOrderAction,
  autoHeight = true,
  searchOnly = false,
}: LegacyTempOrdersGridProps) {
  "use no memo";

  const [gridKey, setGridKey] = useState(0);
  const [gridInitialState, setGridInitialState] = useState<
    GridState | undefined
  >(initialGridState);
  const gridRef = useRef<AgGridReact<LegacyTempOrderIssue>>(null);
  const [hiddenColumnIds, setHiddenColumnIds] = useState(
    () => initialGridState?.columnVisibility?.hiddenColIds ?? [],
  );
  const [pinnedColumnIds, setPinnedColumnIds] = useState<{
    left: string[];
    right: string[];
  }>({
    left: initialGridState?.columnPinning?.leftColIds ?? [],
    right: initialGridState?.columnPinning?.rightColIds ?? [],
  });
  const [daysToFetch, setDaysToFetch] = useState(initialDaysToFetch);
  const [daysInput, setDaysInput] = useState(String(initialDaysToFetch));
  const [daysDialogOpen, setDaysDialogOpen] = useState(false);
  const [columnDialogOpen, setColumnDialogOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [filteredOrderCount, setFilteredOrderCount] = useState<
    number | undefined
  >(undefined);
  const [isFilterActive, setIsFilterActive] = useState(false);
  const [jsonDialog, setJsonDialog] = useState<{
    data: object;
    title: string;
  } | null>(null);

  const {
    data: orders = [],
    error,
    isError,
    isFetching,
    isPending,
  } = useQuery({
    queryKey: searchOnly
      ? ["legacy-temp-orders-search", searchTerm]
      : ["legacy-temp-orders", ignored, daysToFetch],
    queryFn: async (): Promise<LegacyTempOrderIssuesResponse> => {
      const response = await fetch(
        searchOnly
          ? `/api/orders?search=${encodeURIComponent(searchTerm)}`
          : `/api/orders?days=${daysToFetch}&ignored=${ignored ? "true" : "false"}`,
        {
          cache: "no-store",
          credentials: "include",
        },
      );

      if (!response.ok) {
        throw new Error(
          searchOnly
            ? "Unable to search legacy temp orders."
            : ignored
            ? "Unable to load ignored legacy temp orders."
            : "Unable to load legacy temp order issues.",
        );
      }

      return response.json();
    },
    enabled: !searchOnly || searchTerm.trim() !== "",
    refetchInterval: searchOnly ? false : 5000,
  });

  const columns = useMemo<ColDef<LegacyTempOrderIssue>[]>(
    () => {
      const baseColumns: ColDef<LegacyTempOrderIssue>[] = [
        {
          field: "transactionId",
          headerName: "Transaction ID",
          minWidth: 150,
          pinned: "left",
          cellRenderer: "agGroupCellRenderer",
          cellRendererParams: {
            innerRenderer: ({
              data,
              node,
            }: ICellRendererParams<LegacyTempOrderIssue>) =>
              data ? (
                <Button
                  className="h-auto p-0 font-normal text-zinc-950 hover:text-zinc-950"
                  type="button"
                  variant="link"
                  onClick={(event) => {
                    event.stopPropagation();
                    node.setExpanded(!node.expanded);
                  }}
                >
                  {data.transactionId}
                </Button>
              ) : null,
          },
        },
        {
          cellDataType: false,
          colId: "orderJson",
          headerName: "Order JSON",
          filter: "agTextColumnFilter",
          minWidth: 140,
          valueGetter: ({ data }) => stringifyJsonColumnValue(data?.orderJson),
          valueFormatter: ({ value }) => formatCellValue(value),
          cellRenderer: ({
            data,
          }: ICellRendererParams<LegacyTempOrderIssue>) => (
            <Button
              size="sm"
              type="button"
              variant="link"
              onClick={(event) => {
                event.stopPropagation();
                setJsonDialog({
                  data: getJsonViewerData(data?.orderJson),
                  title: "Order JSON",
                });
              }}
            >
              View JSON
            </Button>
          ),
        },
        {
          field: "paymentStatus",
          headerName: "Payment Status",
          minWidth: 160,
        },
        {
          field: "orderStatus",
          headerName: "Order Status",
          minWidth: 160,
        },
        {
          cellDataType: false,
          colId: "paymentDetails",
          headerName: "Payment Details",
          filter: "agTextColumnFilter",
          minWidth: 160,
          valueGetter: ({ data }) =>
            stringifyJsonColumnValue(data?.paymentDetails),
          valueFormatter: ({ value }) => formatCellValue(value),
          cellRenderer: ({
            data,
          }: ICellRendererParams<LegacyTempOrderIssue>) => (
            <Button
              size="sm"
              type="button"
              variant="link"
              onClick={(event) => {
                event.stopPropagation();
                setJsonDialog({
                  data: getJsonViewerData(data?.paymentDetails),
                  title: "Payment Details",
                });
              }}
            >
              View JSON
            </Button>
          ),
        },
        {
          field: "createdAt",
          headerName: "Created (IST)",
          minWidth: 180,
          valueFormatter: ({ value }) =>
            dateTimeFormatter.format(new Date(value)),
        },
        {
          field: "updatedAt",
          headerName: "Updated (IST)",
          minWidth: 180,
          sort: "desc",
          valueFormatter: ({ value }) =>
            dateTimeFormatter.format(new Date(value)),
        },
        {
          field: "restaurantName",
          headerName: "Restaurant Name",
          minWidth: 190,
        },
        {
          field: "error",
          headerName: "Error",
          minWidth: 260,
          valueGetter: ({ data }) => formatCellValue(data?.error),
          tooltipValueGetter: ({ value }) => formatCellValue(value),
        },
        {
          field: "orderNumber",
          headerName: "Order Number",
          minWidth: 190,
          valueGetter: ({ data }) => formatCellValue(data?.orderNumber),
        },
      ];

      if (!orderActionLabel || !onOrderAction) {
        return baseColumns;
      }

      return [
        ...baseColumns,
        {
          colId: "actions",
          headerName: "Actions",
          minWidth: 130,
          pinned: "right",
          sortable: false,
          filter: false,
          cellRenderer: ({
            data,
          }: ICellRendererParams<LegacyTempOrderIssue>) =>
            data ? (
              <Button
                size="sm"
                type="button"
                variant="outline"
                onClick={(event) => {
                  event.stopPropagation();
                  onOrderAction(data);
                }}
              >
                {orderActionLabel}
              </Button>
            ) : null,
        },
      ];
    },
    [orderActionLabel, onOrderAction],
  );

  const updateFilterCounts = useCallback(
    (api: GridApi<LegacyTempOrderIssue>) => {
      setFilteredOrderCount(api.getDisplayedRowCount());
      setIsFilterActive(
        api.isAnyFilterPresent() || api.getAdvancedFilterModel() !== null,
      );
    },
    [],
  );

  const handleGridReady = useCallback(
    (event: GridReadyEvent<LegacyTempOrderIssue>) => {
      const columnState = event.api.getColumnState();

      setHiddenColumnIds(
        columnState
          .filter((columnStateItem) => columnStateItem.hide)
          .map((columnStateItem) => columnStateItem.colId),
      );
      setPinnedColumnIds({
        left: columnState
          .filter((columnStateItem) => columnStateItem.pinned === "left")
          .map((columnStateItem) => columnStateItem.colId),
        right: columnState
          .filter((columnStateItem) => columnStateItem.pinned === "right")
          .map((columnStateItem) => columnStateItem.colId),
      });
      updateFilterCounts(event.api);
    },
    [updateFilterCounts],
  );

  const handleFilterChanged = useCallback(
    (event: FilterChangedEvent<LegacyTempOrderIssue>) => {
      updateFilterCounts(event.api);
    },
    [updateFilterCounts],
  );

  const handleModelUpdated = useCallback(
    (event: ModelUpdatedEvent<LegacyTempOrderIssue>) => {
      updateFilterCounts(event.api);
    },
    [updateFilterCounts],
  );

  const handleStateUpdated = useCallback(
    (event: StateUpdatedEvent<LegacyTempOrderIssue>) => {
      if (gridStateCookieName) {
        saveGridState(gridStateCookieName, event.state);
      }

      setHiddenColumnIds(event.state.columnVisibility?.hiddenColIds ?? []);
      setPinnedColumnIds({
        left: event.state.columnPinning?.leftColIds ?? [],
        right: event.state.columnPinning?.rightColIds ?? [],
      });
    },
    [gridStateCookieName],
  );

  const resetTableState = () => {
    if (gridStateCookieName) {
      deleteSavedGridState(gridStateCookieName);
    }

    setGridInitialState(undefined);
    setHiddenColumnIds([]);
    setPinnedColumnIds({
      left: [],
      right: [],
    });
    setFilteredOrderCount(undefined);
    setIsFilterActive(false);
    setGridKey((currentGridKey) => currentGridKey + 1);
  };

  const displayedOrderCount = filteredOrderCount ?? orders.length;
  const hasSubmittedSearch = searchTerm.trim() !== "";

  return (
    <>
      {searchOnly ? (
        <form
          className="mb-4 flex w-full flex-col gap-3 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            setFilteredOrderCount(undefined);
            setIsFilterActive(false);
            setSearchTerm(searchInput.trim());
          }}
        >
          <Input
            className="h-10 min-w-0 flex-1 bg-white sm:w-auto"
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search last 100 days by transaction ID, order JSON, or payment JSON"
            value={searchInput}
          />
          <Button
            className="h-10 shrink-0 sm:w-32"
            disabled={!searchInput.trim()}
            type="submit"
          >
            Search
          </Button>
        </form>
      ) : null}
      {!searchOnly || hasSubmittedSearch ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold leading-none">
            {title}{" "}
            {isFilterActive
              ? `(${displayedOrderCount} filtered / ${orders.length} total)`
              : `(${orders.length} total)`}
          </h2>
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground">
              {isPending ? "Loading..." : isFetching ? "Refreshing..." : " "}
            </span>
            {!searchOnly ? (
              <>
                <Dialog
                  open={daysDialogOpen}
                  onOpenChange={(open) => {
                    setDaysDialogOpen(open);

                    if (open) {
                      setDaysInput(String(daysToFetch));
                    }
                  }}
                >
                  <Button
                    size="sm"
                    type="button"
                    variant="outline"
                    onClick={() => setDaysDialogOpen(true)}
                  >
                    {daysToFetch} {daysToFetch === 1 ? "day" : "days"}
                  </Button>
                  <DialogContent className="max-w-sm border-zinc-200 bg-white text-zinc-950 shadow-2xl">
                    <DialogHeader>
                      <DialogTitle>Set days</DialogTitle>
                    </DialogHeader>
                    <form
                      className="grid gap-4"
                      onSubmit={(event) => {
                        event.preventDefault();

                        const nextDaysToFetch = Number(daysInput);

                        if (
                          Number.isInteger(nextDaysToFetch) &&
                          nextDaysToFetch >= 1 &&
                          nextDaysToFetch <= 100
                        ) {
                          if (daysToFetchCookieName) {
                            saveDaysToFetch(
                              daysToFetchCookieName,
                              nextDaysToFetch,
                            );
                          }

                          setDaysToFetch(nextDaysToFetch);
                          setDaysDialogOpen(false);
                        }
                      }}
                    >
                      <label className="grid gap-2 text-sm">
                        <span>Days (1 to 100)</span>
                        <Input
                          max={100}
                          min={1}
                          onChange={(event) =>
                            setDaysInput(event.target.value)
                          }
                          required
                          step={1}
                          type="number"
                          value={daysInput}
                        />
                      </label>
                      <div className="flex justify-end">
                        <Button
                          disabled={
                            !Number.isInteger(Number(daysInput)) ||
                            Number(daysInput) < 1 ||
                            Number(daysInput) > 100
                          }
                          type="submit"
                        >
                          Save
                        </Button>
                      </div>
                    </form>
                  </DialogContent>
                </Dialog>
                <Dialog
                  open={columnDialogOpen}
                  onOpenChange={setColumnDialogOpen}
                >
                  <Button
                    size="sm"
                    type="button"
                    variant="outline"
                    onClick={() => setColumnDialogOpen(true)}
                  >
                    Columns
                  </Button>
                  <DialogContent className="max-w-2xl border-zinc-200 bg-white text-zinc-950 shadow-2xl">
                    <DialogHeader>
                      <DialogTitle>Select columns</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-3">
                      {columns.flatMap((column) => {
                        const columnId = getColumnDefinitionId(column);

                        if (!columnId) {
                          return [];
                        }

                        return [
                          <div
                            className="grid gap-3 rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm sm:grid-cols-[1fr_auto_auto]"
                            key={columnId}
                          >
                            <label className="flex items-center justify-between gap-3">
                              <span>{column.headerName ?? columnId}</span>
                              <input
                                checked={!hiddenColumnIds.includes(columnId)}
                                className="h-4 w-4 accent-zinc-950"
                                onChange={(event) =>
                                  gridRef.current?.api.setColumnsVisible(
                                    [columnId],
                                    event.target.checked,
                                  )
                                }
                                type="checkbox"
                              />
                            </label>
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                className="w-16"
                                size="sm"
                                type="button"
                                variant={
                                  pinnedColumnIds.left.includes(columnId)
                                    ? "default"
                                    : "outline"
                                }
                                onClick={() =>
                                  gridRef.current?.api.setColumnsPinned(
                                    [columnId],
                                    "left",
                                  )
                                }
                              >
                                Left
                              </Button>
                              <Button
                                className="w-16"
                                size="sm"
                                type="button"
                                variant={
                                  pinnedColumnIds.right.includes(columnId)
                                    ? "default"
                                    : "outline"
                                }
                                onClick={() =>
                                  gridRef.current?.api.setColumnsPinned(
                                    [columnId],
                                    "right",
                                  )
                                }
                              >
                                Right
                              </Button>
                              <Button
                                className="w-20"
                                size="sm"
                                type="button"
                                variant={
                                  pinnedColumnIds.left.includes(columnId) ||
                                  pinnedColumnIds.right.includes(columnId)
                                    ? "outline"
                                    : "default"
                                }
                                onClick={() =>
                                  gridRef.current?.api.setColumnsPinned(
                                    [columnId],
                                    null,
                                  )
                                }
                              >
                                None
                              </Button>
                            </div>
                          </div>,
                        ];
                      })}
                    </div>
                    <div className="flex justify-end">
                      <DialogClose asChild>
                        <Button type="button" variant="outline">
                          Close
                        </Button>
                      </DialogClose>
                    </div>
                  </DialogContent>
                </Dialog>
                <Button
                  size="sm"
                  type="button"
                  variant="outline"
                  onClick={resetTableState}
                >
                  Reset table state
                </Button>
                {ignoredOrdersHref ? (
                  <Link
                    className={buttonVariants({
                      size: "sm",
                      variant: "outline",
                    })}
                    href={ignoredOrdersHref}
                  >
                    Show ignored orders
                  </Link>
                ) : null}
                {allOrdersLookupHref ? (
                  <Link
                    className={buttonVariants({
                      size: "sm",
                      variant: "outline",
                    })}
                    href={allOrdersLookupHref}
                  >
                    All orders lookup
                  </Link>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      ) : null}
      {isError ? (
        <div className="py-8 text-sm text-destructive">{error.message}</div>
      ) : !searchOnly || hasSubmittedSearch ? (
        <div
          className={
            autoHeight
              ? "relative min-h-40 w-full py-4"
              : "relative h-[55vh] w-full py-4"
          }
        >
          <AgGridReact
            cellSelection
            key={gridKey}
            ref={gridRef}
            columnDefs={columns}
            defaultColDef={defaultColumnDefinition}
            detailCellRenderer={OrderDetailsPanel}
            detailRowHeight={640}
            domLayout={autoHeight ? "autoHeight" : undefined}
            enableAdvancedFilter
            initialState={gridInitialState}
            masterDetail
            onFilterChanged={handleFilterChanged}
            onGridReady={handleGridReady}
            onModelUpdated={handleModelUpdated}
            onStateUpdated={handleStateUpdated}
            rowData={orders}
            suppressNoRowsOverlay
            theme={orderGridTheme}
            tooltipShowDelay={200}
          />
          {isFetching ? (
            <div className="absolute inset-x-0 top-16 z-10 flex justify-center">
              <div className="rounded-md border border-zinc-200 bg-white px-4 py-2 text-sm font-medium text-zinc-700 shadow-sm">
                {isPending ? "Loading orders..." : "Refreshing orders..."}
              </div>
            </div>
          ) : null}
          {!isFetching && orders.length === 0 ? (
            <div className="pointer-events-none absolute inset-x-0 top-32 z-10 flex justify-center">
              <div className="rounded-md border border-zinc-200 bg-white px-4 py-2 text-sm text-zinc-700 shadow-sm">
                {searchOnly
                  ? "No orders matched your search."
                  : ignored
                  ? "No ignored orders for the selected duration."
                  : "No orders for the selected duration."}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
      <Dialog
        open={jsonDialog !== null}
        onOpenChange={(open) => {
          if (!open) {
            setJsonDialog(null);
          }
        }}
      >
        <DialogContent className="border-zinc-200 bg-white text-zinc-950 shadow-2xl">
          <DialogHeader>
            <DialogTitle>{jsonDialog?.title}</DialogTitle>
          </DialogHeader>
          <div className="max-h-[65vh] overflow-auto rounded-md border border-zinc-200 bg-white p-4 font-mono text-xs leading-relaxed">
            {jsonDialog ? (
              <JsonView
                clickToExpandNode
                data={jsonDialog.data}
                shouldExpandNode={allExpanded}
                style={defaultStyles}
              />
            ) : null}
          </div>
          <div className="flex justify-end">
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Close
              </Button>
            </DialogClose>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function useUpdateOrderIgnoredStateMutation(onSuccess?: () => void) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      orderId,
      isIgnoredOnOrderErrors,
    }: {
      orderId: string;
      isIgnoredOnOrderErrors: boolean;
    }) => {
      const response = await fetch("/api/orders", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ id: orderId, isIgnoredOnOrderErrors }),
      });

      if (!response.ok) {
        throw new Error("Unable to update order.");
      }
    },
    onSuccess: async () => {
      onSuccess?.();
      await queryClient.invalidateQueries({
        queryKey: ["legacy-temp-orders"],
      });
    },
  });
}

type RecentLegacyTempOrdersTableProps = {
  initialDaysToFetch: number;
  initialGridState?: GridState;
};

export function RecentLegacyTempOrdersTable({
  initialDaysToFetch,
  initialGridState,
}: RecentLegacyTempOrdersTableProps) {
  "use no memo";

  const [orderToIgnore, setOrderToIgnore] =
    useState<LegacyTempOrderIssue | null>(null);
  const updateOrderIgnoredStateMutation =
    useUpdateOrderIgnoredStateMutation(() => setOrderToIgnore(null));

  return (
    <div className="w-full">
      <LegacyTempOrdersGrid
        title="Order Issues"
        ignored={false}
        initialDaysToFetch={initialDaysToFetch}
        initialGridState={initialGridState}
        gridStateCookieName={gridStateCookieName}
        daysToFetchCookieName={daysToFetchCookieName}
        orderActionLabel="Ignore"
        onOrderAction={(order) => {
          updateOrderIgnoredStateMutation.reset();
          setOrderToIgnore(order);
        }}
        ignoredOrdersHref="/ignored-orders"
        allOrdersLookupHref="/all-orders"
      />
      <Dialog
        open={orderToIgnore !== null}
        onOpenChange={(open) => {
          if (!open && !updateOrderIgnoredStateMutation.isPending) {
            setOrderToIgnore(null);
          }
        }}
      >
        <DialogContent className="border-zinc-200 bg-white text-zinc-950 shadow-2xl">
          <DialogHeader>
            <DialogTitle>Ignore order</DialogTitle>
          </DialogHeader>
          <p className="text-sm">
            Are you sure you want to ignore this order?
          </p>
          <div className="max-h-[55vh] overflow-auto rounded-md border border-zinc-200 bg-white p-4 font-mono text-xs leading-relaxed">
            {orderToIgnore ? (
              <JsonView
                clickToExpandNode
                data={getJsonViewerData(orderToIgnore.orderJson)}
                shouldExpandNode={allExpanded}
                style={defaultStyles}
              />
            ) : null}
          </div>
          {updateOrderIgnoredStateMutation.isError ? (
            <div className="text-sm text-destructive">
              {updateOrderIgnoredStateMutation.error.message}
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button
              disabled={updateOrderIgnoredStateMutation.isPending}
              type="button"
              variant="outline"
              onClick={() => setOrderToIgnore(null)}
            >
              No
            </Button>
            <Button
              disabled={
                updateOrderIgnoredStateMutation.isPending || !orderToIgnore
              }
              type="button"
              onClick={() => {
                if (orderToIgnore) {
                  updateOrderIgnoredStateMutation.mutate({
                    orderId: orderToIgnore.id,
                    isIgnoredOnOrderErrors: true,
                  });
                }
              }}
            >
              {updateOrderIgnoredStateMutation.isPending ? "Ignoring..." : "Yes"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

type IgnoredLegacyTempOrdersTableProps = {
  initialDaysToFetch: number;
  initialGridState?: GridState;
};

export function IgnoredLegacyTempOrdersTable({
  initialDaysToFetch,
  initialGridState,
}: IgnoredLegacyTempOrdersTableProps) {
  "use no memo";

  const updateOrderIgnoredStateMutation = useUpdateOrderIgnoredStateMutation();

  return (
    <div className="w-full">
      <LegacyTempOrdersGrid
        title="Ignored Orders"
        ignored
        initialDaysToFetch={initialDaysToFetch}
        initialGridState={initialGridState}
        gridStateCookieName={ignoredOrdersGridStateCookieName}
        daysToFetchCookieName={ignoredOrdersDaysToFetchCookieName}
        orderActionLabel="Restore"
        onOrderAction={(order) => {
          updateOrderIgnoredStateMutation.reset();
          updateOrderIgnoredStateMutation.mutate({
            orderId: order.id,
            isIgnoredOnOrderErrors: false,
          });
        }}
      />
      {updateOrderIgnoredStateMutation.isError ? (
        <div className="text-sm text-destructive">
          {updateOrderIgnoredStateMutation.error.message}
        </div>
      ) : null}
    </div>
  );
}

export function AllLegacyTempOrdersLookupTable() {
  "use no memo";

  return (
    <div className="w-full">
      <LegacyTempOrdersGrid
        title="All orders lookup"
        initialDaysToFetch={1}
        searchOnly
      />
    </div>
  );
}

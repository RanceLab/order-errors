"use client";

import {
  AllCommunityModule,
  type ColDef,
  type GridState,
  type GridReadyEvent,
  type ICellRendererParams,
  ModuleRegistry,
  type StateUpdatedEvent,
  themeQuartz,
} from "ag-grid-community";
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
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

ModuleRegistry.registerModules([AllCommunityModule]);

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

type LegacyTempOrdersGridProps = {
  title: string;
  ignored: boolean;
  initialDaysToFetch: number;
  initialGridState?: GridState;
  gridStateCookieName: string;
  daysToFetchCookieName: string;
  onShowIgnoredOrders?: () => void;
  orderActionLabel?: string;
  onOrderAction?: (order: LegacyTempOrderIssue) => void;
  autoHeight?: boolean;
};

function LegacyTempOrdersGrid({
  title,
  ignored,
  initialDaysToFetch,
  initialGridState,
  gridStateCookieName,
  daysToFetchCookieName,
  onShowIgnoredOrders,
  orderActionLabel,
  onOrderAction,
  autoHeight = true,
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
    queryKey: ["legacy-temp-orders", ignored, daysToFetch],
    queryFn: async (): Promise<LegacyTempOrderIssuesResponse> => {
      const response = await fetch(
        `/api/orders?days=${daysToFetch}&ignored=${ignored ? "true" : "false"}`,
        {
          cache: "no-store",
        },
      );

      if (!response.ok) {
        throw new Error(
          ignored
            ? "Unable to load ignored legacy temp orders."
            : "Unable to load legacy temp order issues.",
        );
      }

      return response.json();
    },
    refetchInterval: 5000,
  });

  const columns = useMemo<ColDef<LegacyTempOrderIssue>[]>(
    () => {
      const baseColumns: ColDef<LegacyTempOrderIssue>[] = [
        {
          field: "transactionId",
          headerName: "Transaction ID",
          minWidth: 150,
        },
        {
          field: "orderJson",
          headerName: "Order JSON",
          minWidth: 140,
          cellRenderer: ({
            data,
          }: ICellRendererParams<LegacyTempOrderIssue>) => (
            <Button
              size="sm"
              type="button"
              variant="link"
              onClick={() =>
                setJsonDialog({
                  data: getJsonViewerData(data?.orderJson),
                  title: "Order JSON",
                })
              }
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
          field: "paymentDetails",
          headerName: "Payment Details",
          minWidth: 160,
          cellRenderer: ({
            data,
          }: ICellRendererParams<LegacyTempOrderIssue>) => (
            <Button
              size="sm"
              type="button"
              variant="link"
              onClick={() =>
                setJsonDialog({
                  data: getJsonViewerData(data?.paymentDetails),
                  title: "Payment Details",
                })
              }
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
                onClick={() => onOrderAction(data)}
              >
                {orderActionLabel}
              </Button>
            ) : null,
        },
      ];
    },
    [orderActionLabel, onOrderAction],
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
    },
    [],
  );

  const handleStateUpdated = useCallback(
    (event: StateUpdatedEvent<LegacyTempOrderIssue>) => {
      saveGridState(gridStateCookieName, event.state);
      setHiddenColumnIds(event.state.columnVisibility?.hiddenColIds ?? []);
      setPinnedColumnIds({
        left: event.state.columnPinning?.leftColIds ?? [],
        right: event.state.columnPinning?.rightColIds ?? [],
      });
    },
    [gridStateCookieName],
  );

  const resetTableState = () => {
    deleteSavedGridState(gridStateCookieName);
    setGridInitialState(undefined);
    setHiddenColumnIds([]);
    setPinnedColumnIds({
      left: [],
      right: [],
    });
    setGridKey((currentGridKey) => currentGridKey + 1);
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold leading-none">
          {title} ({orders.length})
        </h2>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">
            {isPending ? "Loading..." : isFetching ? "Refreshing..." : " "}
          </span>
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
                    saveDaysToFetch(daysToFetchCookieName, nextDaysToFetch);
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
                    onChange={(event) => setDaysInput(event.target.value)}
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
          <Dialog open={columnDialogOpen} onOpenChange={setColumnDialogOpen}>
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
          {onShowIgnoredOrders ? (
            <Button
              size="sm"
              type="button"
              variant="outline"
              onClick={onShowIgnoredOrders}
            >
              Show ignored orders
            </Button>
          ) : null}
        </div>
      </div>
      {isError ? (
        <div className="py-8 text-sm text-destructive">{error.message}</div>
      ) : (
        <div
          className={
            autoHeight
              ? "relative min-h-40 w-full py-4"
              : "relative h-[55vh] w-full py-4"
          }
        >
          <AgGridReact
            key={gridKey}
            ref={gridRef}
            columnDefs={columns}
            defaultColDef={defaultColumnDefinition}
            domLayout={autoHeight ? "autoHeight" : undefined}
            initialState={gridInitialState}
            onGridReady={handleGridReady}
            onStateUpdated={handleStateUpdated}
            overlayNoRowsTemplate={
              ignored
                ? "<span>No ignored orders for the selected duration.</span>"
                : "<span>No orders for the selected duration.</span>"
            }
            rowData={orders}
            suppressNoRowsOverlay={isFetching}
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
        </div>
      )}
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

type RecentLegacyTempOrdersTableProps = {
  initialDaysToFetch: number;
  initialGridState?: GridState;
  initialIgnoredOrdersDaysToFetch: number;
  initialIgnoredOrdersGridState?: GridState;
};

export function RecentLegacyTempOrdersTable({
  initialDaysToFetch,
  initialGridState,
  initialIgnoredOrdersDaysToFetch,
  initialIgnoredOrdersGridState,
}: RecentLegacyTempOrdersTableProps) {
  "use no memo";

  const queryClient = useQueryClient();
  const [ignoredOrdersDialogOpen, setIgnoredOrdersDialogOpen] = useState(false);
  const [orderToIgnore, setOrderToIgnore] =
    useState<LegacyTempOrderIssue | null>(null);

  const updateOrderIgnoredStateMutation = useMutation({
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
        body: JSON.stringify({ id: orderId, isIgnoredOnOrderErrors }),
      });

      if (!response.ok) {
        throw new Error("Unable to update order.");
      }
    },
    onSuccess: async () => {
      setOrderToIgnore(null);
      await queryClient.invalidateQueries({
        queryKey: ["legacy-temp-orders"],
      });
    },
  });

  return (
    <Card className="p-6">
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
        onShowIgnoredOrders={() => setIgnoredOrdersDialogOpen(true)}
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
      <Dialog
        open={ignoredOrdersDialogOpen}
        onOpenChange={setIgnoredOrdersDialogOpen}
      >
        <DialogContent className="max-w-[calc(100%-2rem)] border-zinc-200 bg-white text-zinc-950 shadow-2xl xl:max-w-7xl">
          <LegacyTempOrdersGrid
            title="Ignored Orders"
            ignored
            initialDaysToFetch={initialIgnoredOrdersDaysToFetch}
            initialGridState={initialIgnoredOrdersGridState}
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
            autoHeight={false}
          />
          {updateOrderIgnoredStateMutation.isError && !orderToIgnore ? (
            <div className="text-sm text-destructive">
              {updateOrderIgnoredStateMutation.error.message}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

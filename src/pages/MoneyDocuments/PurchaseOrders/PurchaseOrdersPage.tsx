import { createColumnHelper } from "@tanstack/react-table"
import { useMemo } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { useFormat } from "@/app/settings"
import { BranchFilter } from "@/components/BranchFilter"
import { DataGrid, type GridFeatures } from "@/components/DataGrid"
import { DocumentLink } from "@/components/DocumentLink"
import { SearchInput } from "@/components/SearchInput"
import { AdvancedSearchButton, ListWindowInfo } from "@/components/TopBarButton"
import { TopBarActions } from "@/components/TopBarActions"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useAdvancedSearch, useBranchFilter } from "@/lib/listParams"
import { cn } from "@/lib/utils"
import { PurchaseOrderProgress } from "./PurchaseOrderStatus"
import { usePurchaseOrders, usePurchaseOrderCount, usePurchaseOrderSearch } from "./api"
import { isCancelled, statusLabels, type PurchaseOrderStatus, type PurchaseOrderSummary } from "./types"

const columnHelper = createColumnHelper<GridFeatures, PurchaseOrderSummary>()

const groups = {
  pending: { label: "Pending", has: (status: PurchaseOrderStatus) => status === "pending" },
  approved: { label: "Approved", has: (status: PurchaseOrderStatus) => status === "approved" },
  completed: { label: "Completed", has: (status: PurchaseOrderStatus) => status === "completed" },
  rejected: { label: "Rejected", has: (status: PurchaseOrderStatus) => status === "rejected" },
  cancelled: { label: "Cancelled", has: isCancelled },
}

// The frosted look of the filter controls over the scene band.
const glass = "rounded-xl border border-foreground/10 bg-card/60 shadow-xs"
const groupKeys = Object.keys(groups) as Group[]

type Group = keyof typeof groups

// No Create button: a PO is made from a local internal requisition ("Approve & create purchase order" there).
export function PurchaseOrdersPage() {
  const format = useFormat()
  const orders = usePurchaseOrders()

  const rows = orders.data

  const count = usePurchaseOrderCount()

  const advanced = useAdvancedSearch()

  const branch = useBranchFilter()

  const found = usePurchaseOrderSearch(advanced.query, { limit: advanced.limit })

  // The filters live in the URL, like the search, so a filtered list can be shared and survives going back.
  const [searchParams, setSearchParams] = useSearchParams()

  const group = searchParams.get("status") as Group | null

  const supplier = searchParams.get("supplier")

  // A changed filter changes the rows, so the grid goes back to its first page.
  const setFilter = (name: string, value: string | undefined) =>
    setSearchParams(
      (params) => {
        const next = new URLSearchParams(params)
        if (value) next.set(name, value)
        else next.delete(name)
        next.delete("page")
        return next
      },
      { replace: true },
    )

  const suppliers = useMemo(
    () =>
      [...new Map(rows?.map((po) => [po.supplierId, po.supplier.name])).entries()].sort((a, b) => a[1].localeCompare(b[1])),
    [rows],
  )

  // Everything but the status, so each status tab can count what it would show.
  const matchesOthers = useMemo(
    () => (po: PurchaseOrderSummary) => branch.matches(po) && (!supplier || po.supplierId === supplier),
    [branch, supplier],
  )

  const rowFilter = useMemo(
    () => (po: PurchaseOrderSummary) => (!group || !groups[group] || groups[group].has(po.status)) && matchesOthers(po),
    [group, matchesOthers],
  )

  const groupCount = (key: Group | undefined) =>
    rows?.filter((po) => (!key || groups[key].has(po.status)) && matchesOthers(po)).length

  // Status is a searchable column, so typing "pending" in the search box shows only those.
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("purchaseOrderNumber", {
          header: "PO No.",
          cell: (info) => (
            <Link
              to={`/purchase-orders/${info.row.original.id}`}
              className="inline-block rounded-md border bg-muted/50 px-2 py-1 font-mono text-xs font-medium tabular-nums hover:underline"
            >
              {info.getValue()}
            </Link>
          ),
        }),
        columnHelper.accessor((po) => po.internalRequisition.internalRequisitionNumber, {
          id: "ir",
          header: "IR No.",
          cell: (info) => (
            <DocumentLink
              permission="INTERNAL_REQUISITIONS.VIEW"
              to={`/internal-requisitions/${info.row.original.internalRequisition.id}`}
            >
              {info.getValue()}
            </DocumentLink>
          ),
        }),
        columnHelper.accessor((po) => `${po.supplier.code} - ${po.supplier.name}`, {
          id: "supplier",
          header: "Supplier",
          cell: ({ row: { original: po } }) => (
            <div className="min-w-0">
              <div className="max-w-72 truncate font-medium" title={po.supplier.name}>
                {po.supplier.name}
              </div>
              <div className="text-xs text-muted-foreground">{po.supplier.code}</div>
            </div>
          ),
        }),
        columnHelper.accessor((po) => po.creator?.name ?? "—", { id: "createdBy", header: "Created by" }),
        columnHelper.accessor("purchaseOrderDate", {
          header: "Date",
          cell: (info) => <span className="whitespace-nowrap">{format.date(info.getValue())}</span>,
        }),
        columnHelper.accessor("grandTotal", {
          header: () => <div className="text-right">Total</div>,
          // A cancelled order is worth nothing; its total stays on the detail page.
          cell: (info) => (
            <div
              className={cn(
                "text-right whitespace-nowrap tabular-nums",
                isCancelled(info.row.original.status) && "text-muted-foreground line-through",
              )}
            >
              {format.money(info.getValue())}
            </div>
          ),
        }),
        columnHelper.accessor((po) => statusLabels[po.status], {
          id: "status",
          header: "Status",
          cell: (info) => <PurchaseOrderProgress status={info.row.original.status} compact />,
        }),
      ]),
    [format],
  )

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <TopBarActions>
        <SearchInput placeholder="Search PO no., IR no., supplier…" />
        <AdvancedSearchButton search={advanced} />
        <ListWindowInfo loaded={rows?.length} total={count.data} label="purchase orders" />
      </TopBarActions>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Purchase orders</h1>
        <p className="text-sm text-muted-foreground">
          Orders sent to suppliers. Each one is made from an approved local requisition.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <nav className={cn(glass, "flex flex-wrap gap-0.5 p-1")} aria-label="Status">
          {[undefined, ...groupKeys].map((key) => (
            <button
              key={key ?? "all"}
              type="button"
              aria-current={(group ?? undefined) === key ? "page" : undefined}
              onClick={() => setFilter("status", key)}
              className={cn(
                "flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm whitespace-nowrap transition-colors",
                (group ?? undefined) === key
                  ? "bg-card font-semibold text-foreground shadow-sm"
                  : "font-medium text-muted-foreground hover:text-foreground",
              )}
            >
              {key ? groups[key].label : "All"}
              <span className="text-xs font-normal text-muted-foreground tabular-nums">
                {groupCount(key)?.toLocaleString()}
              </span>
            </button>
          ))}
        </nav>
        <Select value={supplier ?? "all"} onValueChange={(value) => setFilter("supplier", value === "all" ? undefined : value)}>
          <SelectTrigger className={cn(glass, "h-10 max-w-80")} aria-label="Supplier">
            <span className="text-muted-foreground">Supplier:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            {suppliers.map(([id, name]) => (
              <SelectItem key={id} value={id}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <BranchFilter filter={branch} className={cn(glass, "h-10 w-auto")} />
      </div>
      <DataGrid
        columns={columns}
        query={orders}
        found={found}
        rowFilter={rowFilter}
        label="purchase orders"
        getRowId={(po) => String(po.id)}
        rowHref={(po) => `/purchase-orders/${po.id}`}
      />
    </div>
  )
}

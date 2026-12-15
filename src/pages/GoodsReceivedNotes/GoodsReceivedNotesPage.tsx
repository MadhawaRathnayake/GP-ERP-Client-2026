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

import { useGoodsReceivedNotes, useGoodsReceivedNoteCount, useGoodsReceivedNoteSearch } from "./api"
import { statusLabels, type GoodsReceivedNoteStatus, type GoodsReceivedNoteSummary } from "./types"

const statusColours: Record<GoodsReceivedNoteStatus, string> = {
  partiallyCompleted: "text-status-open",
  finalizedWithoutSerials: "text-muted-foreground",
  completed: "text-status-confirmed",
}

export function GoodsReceivedNoteStatusLabel({ status }: { status: GoodsReceivedNoteStatus }) {
  return <span className={cn("font-medium", statusColours[status])}>{statusLabels[status]}</span>
}

const columnHelper = createColumnHelper<GridFeatures, GoodsReceivedNoteSummary>()

const groupKeys = Object.keys(statusLabels) as GoodsReceivedNoteStatus[]
const reachLabels = { local: "Local", international: "International" }

// The frosted look of the filter controls over the scene band.
const glass = "rounded-xl border border-foreground/10 bg-card/60 shadow-xs"

// No Create button: goods are received against an approved purchase order or an approved international internal
// requisition ("Record delivery" there).
export function GoodsReceivedNotesPage() {
  const format = useFormat()
  const notes = useGoodsReceivedNotes()
  const rows = notes.data
  const count = useGoodsReceivedNoteCount()
  const advanced = useAdvancedSearch()
  const branch = useBranchFilter()
  const found = useGoodsReceivedNoteSearch(advanced.query, { limit: advanced.limit })

  // The filters live in the URL, like the search, so a filtered list can be shared and survives going back.
  const [searchParams, setSearchParams] = useSearchParams()
  const status = searchParams.get("status") as GoodsReceivedNoteStatus | null
  const reach = searchParams.get("reach")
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

  // Everything but the status, so each status tab can count what it would show.
  const matchesOthers = useMemo(
    () => (grn: GoodsReceivedNoteSummary) =>
      branch.matches(grn) && (!reach || (reach === "international") === grn.internalRequisition.isInternational),
    [branch, reach],
  )
  const rowFilter = useMemo(
    () => (grn: GoodsReceivedNoteSummary) => (!status || grn.status === status) && matchesOthers(grn),
    [status, matchesOthers],
  )
  const statusCount = (key: GoodsReceivedNoteStatus | undefined) =>
    rows?.filter((grn) => (!key || grn.status === key) && matchesOthers(grn)).length

  // Status is a searchable column, so typing "S/N" in the search box shows the GRNs finalized without serial numbers.
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("grnNumber", {
          header: "GRN No.",
          cell: (info) => (
            <Link
              to={`/goods-received-notes/${info.row.original.id}`}
              className="inline-block rounded-md border bg-muted/50 px-2 py-1 font-mono text-xs font-medium tabular-nums hover:underline"
            >
              {info.getValue()}
            </Link>
          ),
        }),
        columnHelper.accessor((grn) => `${grn.supplier.code} - ${grn.supplier.name}`, {
          id: "supplier",
          header: "Supplier",
          cell: ({ row: { original: grn } }) => (
            <div className="min-w-0">
              <div className="max-w-64 truncate font-medium" title={grn.supplier.name}>
                {grn.supplier.name}
              </div>
              <div className="text-xs text-muted-foreground">
                {grn.supplier.code} · {grn.internalRequisition.isInternational ? "International" : "Local"}
              </div>
            </div>
          ),
        }),
        columnHelper.accessor((grn) => grn.internalRequisition.internalRequisitionNumber, {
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
        columnHelper.accessor((grn) => grn.internalRequisition.purchaseOrder?.purchaseOrderNumber ?? "", {
          id: "po",
          header: "PO No.",
          cell: ({ row: { original: grn } }) => {
            const { purchaseOrder, isInternational } = grn.internalRequisition
            return purchaseOrder ? (
              <DocumentLink permission="PURCHASE_ORDERS.VIEW" to={`/purchase-orders/${purchaseOrder.id}`}>
                {purchaseOrder.purchaseOrderNumber}
              </DocumentLink>
            ) : (
              // International requisitions are received without one.
              <span className="text-xs text-muted-foreground">{isInternational ? "Not needed" : "—"}</span>
            )
          },
        }),
        columnHelper.accessor(
          (grn) => grn.deliveries.flatMap((delivery) => (delivery.supplierInvoiceNumber ? [delivery.supplierInvoiceNumber] : [])).join(", "),
          {
            id: "supplierInvoice",
            header: "Supplier invoices",
            cell: (info) =>
              info.getValue() ? (
                <span className="block max-w-48 truncate font-mono text-xs" title={info.getValue()}>
                  {info.getValue()}
                </span>
              ) : (
                <span className="text-muted-foreground">—</span>
              ),
          },
        ),
        columnHelper.accessor((grn) => grn.deliveries.at(-1)?.receivedDate ?? "", {
          id: "lastDelivery",
          header: "Last delivery",
          cell: ({ getValue, row: { original: grn } }) =>
            getValue() ? (
              <div className="whitespace-nowrap">
                <div>{format.date(getValue())}</div>
                <div className="text-xs text-muted-foreground">
                  {grn.deliveries.length} {grn.deliveries.length === 1 ? "delivery" : "deliveries"}
                </div>
              </div>
            ) : (
              <span className="text-muted-foreground">—</span>
            ),
        }),
        columnHelper.accessor((grn) => grn.creator?.name ?? "—", { id: "preparedBy", header: "Prepared by" }),
        columnHelper.accessor((grn) => statusLabels[grn.status], {
          id: "status",
          header: "Status",
          cell: (info) => <GoodsReceivedNoteStatusLabel status={info.row.original.status} />,
        }),
      ]),
    [format],
  )

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <TopBarActions>
        <SearchInput placeholder="Search GRN, PO or IR no., supplier, invoice…" />
        <AdvancedSearchButton search={advanced} />
        <ListWindowInfo loaded={rows?.length} total={count.data} label="goods received notes" />
      </TopBarActions>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Goods received notes</h1>
        <p className="text-sm text-muted-foreground">
          Goods that arrived from suppliers. Record each delivery on its order; serial numbers can be added at any time.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <nav className={cn(glass, "flex flex-wrap gap-0.5 p-1")} aria-label="Status">
          {[undefined, ...groupKeys].map((key) => (
            <button
              key={key ?? "all"}
              type="button"
              aria-current={(status ?? undefined) === key ? "page" : undefined}
              onClick={() => setFilter("status", key)}
              className={cn(
                "flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm whitespace-nowrap transition-colors",
                (status ?? undefined) === key
                  ? "bg-card font-semibold text-foreground shadow-sm"
                  : "font-medium text-muted-foreground hover:text-foreground",
              )}
            >
              {key ? statusLabels[key] : "All"}
              <span className="text-xs font-normal text-muted-foreground tabular-nums">
                {statusCount(key)?.toLocaleString()}
              </span>
            </button>
          ))}
        </nav>

        <Select value={reach ?? "all"} onValueChange={(value) => setFilter("reach", value === "all" ? undefined : value)}>
          <SelectTrigger className={cn(glass, "h-10")} aria-label="Local or international">
            <span className="text-muted-foreground">Supplier:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any</SelectItem>
            {Object.entries(reachLabels).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <BranchFilter filter={branch} className={cn(glass, "h-10 w-auto")} />
      </div>

      <DataGrid
        columns={columns}
        query={notes}
        found={found}
        rowFilter={rowFilter}
        label="goods received notes"
        getRowId={(grn) => String(grn.id)}
        rowHref={(grn) => `/goods-received-notes/${grn.id}`}
      />
    </div>
  )
}

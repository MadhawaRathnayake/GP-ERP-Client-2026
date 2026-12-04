import { createColumnHelper } from "@tanstack/react-table"
import { useMemo } from "react"
import { Link } from "react-router-dom"

import { useFormat } from "@/app/settings"
import { BranchFilter } from "@/components/BranchFilter"
import { DataGrid, type GridFeatures } from "@/components/DataGrid"
import { SearchInput } from "@/components/SearchInput"
import { AdvancedSearchButton, ListWindowInfo } from "@/components/TopBarButton"
import { TopBarActions } from "@/components/TopBarActions"
import { useAdvancedSearch, useBranchFilter } from "@/lib/listParams"
import { cn } from "@/lib/utils"

import { useGoodsReceivedNotes, useGoodsReceivedNoteCount, useGoodsReceivedNoteSearch } from "./api"
import { statusLabels, type GoodsReceivedNoteStatus, type GoodsReceivedNoteSummary } from "./types"

const statusColours: Record<GoodsReceivedNoteStatus, string> = {
  partiallyCompleted: "text-status-open",
  needSerialNumbers: "text-destructive",
  completed: "text-status-confirmed",
}

export function GoodsReceivedNoteStatusLabel({ status }: { status: GoodsReceivedNoteStatus }) {
  return <span className={cn("font-medium", statusColours[status])}>{statusLabels[status]}</span>
}

const columnHelper = createColumnHelper<GridFeatures, GoodsReceivedNoteSummary>()

// No Create button: goods are received against an approved purchase order or an approved international internal
// requisition ("Record delivery" there).
export function GoodsReceivedNotesPage() {
  const format = useFormat()
  const notes = useGoodsReceivedNotes()
  const count = useGoodsReceivedNoteCount()
  const advanced = useAdvancedSearch()
  const branch = useBranchFilter()
  const found = useGoodsReceivedNoteSearch(advanced.query, { limit: advanced.limit })

  // Status is a searchable column, so typing "serial" in the search box shows the GRNs that need serial numbers.
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("grnNumber", {
          header: "GRN No.",
          cell: (info) => (
            <Link to={`/goods-received-notes/${info.row.original.id}`} className="font-medium hover:underline">
              {info.getValue()}
            </Link>
          ),
        }),
        columnHelper.accessor((grn) => grn.deliveries.at(-1)?.receivedDate ?? "", {
          id: "lastDelivery",
          header: "Last delivery",
          cell: (info) => (info.getValue() ? format.date(info.getValue()) : "—"),
        }),
        columnHelper.accessor((grn) => grn.deliveries.length, { id: "deliveries", header: "Deliveries" }),
        columnHelper.accessor((grn) => grn.internalRequisition.purchaseOrder?.purchaseOrderNumber ?? "—", { id: "po", header: "PO No." }),
        columnHelper.accessor((grn) => grn.internalRequisition.internalRequisitionNumber, { id: "ir", header: "IR No." }),
        columnHelper.accessor((grn) => `${grn.supplier.code} - ${grn.supplier.name}`, { id: "supplier", header: "Supplier" }),
        columnHelper.accessor(
          (grn) => grn.deliveries.flatMap((delivery) => (delivery.supplierInvoiceNumber ? [delivery.supplierInvoiceNumber] : [])).join(", ") || "—",
          { id: "supplierInvoice", header: "Supplier invoices" },
        ),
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
    <div className="space-y-4">
      <TopBarActions>
        {/* Hidden on phones: the search box and button need the room, and the sidebar names the page. */}
        <h1 className="mr-2 hidden text-2xl font-semibold tracking-tight sm:block">Goods received notes</h1>
        <SearchInput placeholder="Search GRN no., PO no., IR no., supplier, invoice, status…" />
        <AdvancedSearchButton search={advanced} />
        <BranchFilter filter={branch} />
        <ListWindowInfo loaded={notes.data?.length} total={count.data} label="goods received notes" />
      </TopBarActions>
      <DataGrid
        columns={columns}
        query={notes}
        found={found}
        rowFilter={branch.matches}
        label="goods received notes"
        getRowId={(grn) => String(grn.id)}
        rowHref={(grn) => `/goods-received-notes/${grn.id}`}
      />
    </div>
  )
}

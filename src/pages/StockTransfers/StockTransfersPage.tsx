import { createColumnHelper } from "@tanstack/react-table"
import { PlusIcon } from "lucide-react"
import { useMemo } from "react"
import { Link } from "react-router-dom"

import { useCan } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { BranchFilter } from "@/components/BranchFilter"
import { DataGrid, type GridFeatures } from "@/components/DataGrid"
import { SearchInput } from "@/components/SearchInput"
import { AdvancedSearchButton, ListWindowInfo, TopBarButton } from "@/components/TopBarButton"
import { TopBarActions } from "@/components/TopBarActions"
import { useAdvancedSearch, useBranchFilter } from "@/lib/listParams"
import { cn } from "@/lib/utils"
import { useWarehouses } from "@/pages/Admin/api"

import { useStockTransferCount, useStockTransferSearch, useStockTransfers } from "./api"
import { statusLabels, type StockTransferStatus, type StockTransferSummary } from "./types"

const statusColours: Record<StockTransferStatus, string> = {
  pending: "text-status-open",
  approved: "text-status-open",
  rejected: "text-destructive",
  inTransit: "text-chart-3",
  completed: "text-status-confirmed",
  cancelled: "text-muted-foreground",
}

export function StockTransferStatusLabel({ status }: { status: StockTransferStatus }) {
  return <span className={cn("font-medium", statusColours[status])}>{statusLabels[status]}</span>
}

const columnHelper = createColumnHelper<GridFeatures, StockTransferSummary>()

export function StockTransfersPage() {
  const can = useCan()
  const format = useFormat()
  const transfers = useStockTransfers()
  const count = useStockTransferCount()
  const advanced = useAdvancedSearch()
  const branch = useBranchFilter()
  const found = useStockTransferSearch(advanced.query, { limit: advanced.limit })
  const { data: warehouses } = useWarehouses()

  // The warehouses are searchable columns, so typing "Replacement" shows the transfers from or to it.
  const columns = useMemo(() => {
    const warehouseName = (id: number) => warehouses?.find((warehouse) => warehouse.id === id)?.name ?? "…"
    return columnHelper.columns([
      columnHelper.accessor("stockTransferNumber", {
        header: "Transfer No.",
        cell: (info) => (
          <Link to={`/stock-transfers/${info.row.original.id}`} className="font-medium hover:underline">
            {info.getValue()}
          </Link>
        ),
      }),
      columnHelper.accessor("createdAt", { header: "Date", cell: (info) => format.date(info.getValue()) }),
      columnHelper.accessor((transfer) => warehouseName(transfer.fromWarehouseId), { id: "from", header: "From" }),
      columnHelper.accessor((transfer) => warehouseName(transfer.toWarehouseId), { id: "to", header: "To" }),
      columnHelper.accessor((transfer) => transfer.remarks ?? "", {
        id: "remarks",
        header: "Remarks",
        cell: (info) => <div className="max-w-72 truncate">{info.getValue() || "—"}</div>,
      }),
      columnHelper.accessor((transfer) => transfer.creator?.name ?? "—", { id: "preparedBy", header: "Prepared by" }),
      columnHelper.accessor((transfer) => statusLabels[transfer.status], {
        id: "status",
        header: "Status",
        cell: (info) => <StockTransferStatusLabel status={info.row.original.status} />,
      }),
    ])
  }, [format, warehouses])

  return (
    <div className="space-y-4">
      <TopBarActions>
        {/* Hidden on phones: the search box and buttons need the room, and the sidebar names the page. */}
        <h1 className="mr-2 hidden text-2xl font-semibold tracking-tight sm:block">Stock transfers</h1>
        <SearchInput placeholder="Search transfer no., warehouse, remarks, status…" />
        <AdvancedSearchButton search={advanced} />
        <BranchFilter filter={branch} />
        {can("STOCK_TRANSFERS.CREATE") && <TopBarButton tone="main" to="/stock-transfers/create" icon={PlusIcon} label="Create new" />}
        <ListWindowInfo loaded={transfers.data?.length} total={count.data} label="stock transfers" />
      </TopBarActions>
      <DataGrid
        columns={columns}
        query={transfers}
        found={found}
        rowFilter={branch.matches}
        label="stock transfers"
        getRowId={(transfer) => String(transfer.id)}
        rowHref={(transfer) => `/stock-transfers/${transfer.id}`}
      />
    </div>
  )
}

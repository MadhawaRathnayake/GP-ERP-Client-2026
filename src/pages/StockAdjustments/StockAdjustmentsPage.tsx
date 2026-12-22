import { useMemo } from "react"
import { Link } from "react-router-dom"
import { useFormat } from "@/app/settings"
import { PagedList, type PagedColumn } from "@/components/PagedList"
import { SearchInput } from "@/components/SearchInput"
import { StatusPill } from "@/components/StatusPill"
import { TopBarActions } from "@/components/TopBarActions"
import { useListParams } from "@/lib/listParams"
import { cn } from "@/lib/utils"
import { useWarehouseName } from "@/pages/Admin/api"
import { useStockAdjustments } from "@/pages/Products/api"
import { changeWords, stockAdjustmentStatusLabels, stockAdjustmentStatusTones, type SavedStockAdjustment } from "@/pages/Products/types"

const showLabels = { all: "All", ...stockAdjustmentStatusLabels }

// The frosted look of the filter controls over the scene band.
const glass = "rounded-xl border border-foreground/10 bg-card/60 shadow-xs"

// The server searches only words of 3 characters or more, and refuses a search with none.
const searchable = (search: string) => /\S{3,}/.test(search)

// Every stock adjustment, newest first, searched and paged on the server. Users who may adjust stock but not see every
// adjustment get only their own (the server decides).
export function StockAdjustmentsPage() {
  const format = useFormat()
  const list = useListParams()

  const show = list.choice("show", showLabels, "all")

  const adjustments = useStockAdjustments({
    q: searchable(list.search) ? list.search : undefined,
    status: show === "all" ? undefined : show,
    page: list.page,
    limit: list.limit,
  })

  const columns = useMemo<PagedColumn<SavedStockAdjustment>[]>(
    () => [
      {
        id: "number",
        header: "No.",
        cell: (adjustment) => (
          <Link to={`/stock-adjustments/${adjustment.id}`} className="font-mono font-medium hover:underline">
            #{adjustment.id}
          </Link>
        ),
      },
      {
        id: "product",
        header: "Product",
        cell: ({ product }) => (
          <div className="min-w-0">
            <div className="font-mono text-sm">{product.sku}</div>
            <div className="max-w-64 truncate text-xs text-muted-foreground" title={product.title}>
              {product.title}
            </div>
          </div>
        ),
      },
      { id: "warehouse", header: "Warehouse", cell: (adjustment) => <WarehouseName id={adjustment.warehouseId} /> },
      { id: "change", header: "Change", cell: (adjustment) => changeWords(adjustment) },
      {
        id: "reason",
        header: "Reason",
        cell: ({ reason }) => (
          <div className="max-w-64 truncate" title={reason}>
            {reason}
          </div>
        ),
      },
      {
        id: "asked",
        header: "Asked by",
        cell: ({ creator, createdAt }) => (
          <div>
            <div>{creator?.name ?? "Unknown"}</div>
            <div className="text-xs text-muted-foreground">{format.date(createdAt)}</div>
          </div>
        ),
      },
      {
        id: "status",
        header: "Status",
        cell: ({ status }) => <StatusPill tone={stockAdjustmentStatusTones[status]}>{stockAdjustmentStatusLabels[status]}</StatusPill>,
      },
    ],
    [format],
  )

  return (
    <div className="space-y-5">
      <TopBarActions>
        <h1 className="mr-2 hidden text-2xl font-semibold tracking-tight sm:block">Stock adjustments</h1>
        <SearchInput placeholder="SKU, product, reason…" />
      </TopBarActions>
      <p className="text-sm text-muted-foreground">Stock changed by hand, with the reason and who decided.</p>
      <nav className={cn(glass, "flex w-fit flex-wrap gap-0.5 p-1")} aria-label="Show">
        {Object.entries(showLabels).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-current={show === value ? "page" : undefined}
            onClick={() => list.set("show", value === "all" ? undefined : value)}
            className={cn(
              "flex h-8 items-center rounded-lg px-3 text-sm whitespace-nowrap transition-colors",
              show === value ? "bg-card font-semibold text-foreground shadow-sm" : "font-medium text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </nav>
      <PagedList
        query={adjustments}
        params={list}
        columns={columns}
        label="stock adjustments"
        filtered={show !== "all"}
        getKey={(adjustment) => adjustment.id}
        rowHref={(adjustment) => `/stock-adjustments/${adjustment.id}`}
      />
    </div>
  )
}

function WarehouseName({ id }: { id: number }) {
  const name = useWarehouseName(id)

  return <>{name ?? `Warehouse ${id}`}</>
}

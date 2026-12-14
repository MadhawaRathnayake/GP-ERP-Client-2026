import { useMemo } from "react"
import { Link } from "react-router-dom"

import { useFormat } from "@/app/settings"
import { BranchFilter } from "@/components/BranchFilter"
import { Empty } from "@/components/DetailCard"
import { DocumentLink } from "@/components/DocumentLink"
import { LifecycleStage, LifecycleTrack } from "@/components/LifecycleBar"
import { PagedList, type PagedColumn } from "@/components/PagedList"
import { SearchInput } from "@/components/SearchInput"
import { TopBarActions } from "@/components/TopBarActions"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useBranchFilter, useListParams } from "@/lib/listParams"
import { cn } from "@/lib/utils"
import { isCancelled as isPurchaseOrderCancelled } from "@/pages/MoneyDocuments/PurchaseOrders/types"

import { useProcurementOrders } from "./api"
import { showLabels, sortLabels, stageLabels, stepSlots, withStepLabels, type ProcurementOrderSummary } from "./types"

// The frosted look of the filter controls over the scene band.
const glass = "rounded-xl border border-foreground/10 bg-card/60 shadow-xs"

// Every internal requisition with its purchase order and goods received, newest first. Searched, sorted and paged on
// the server.
export function PurchaseOverviewPage() {
  const format = useFormat()
  const list = useListParams()
  const sort = list.choice("sort", sortLabels, "requisition")
  const show = list.choice("show", showLabels, "all")
  const branch = useBranchFilter()
  const orders = useProcurementOrders({
    q: list.search,
    sort,
    show,
    branch: branch.branchId,
    page: list.page,
    limit: list.limit,
  })

  const columns = useMemo<PagedColumn<ProcurementOrderSummary>[]>(
    () => [
      // The order's documents from one end to the other, each a link to its own page.
      {
        id: "supplier",
        header: "Supplier",
        cell: (order) => (
          <div className="min-w-0">
            <Link
              to={`/purchase-overview/${order.id}`}
              className="block max-w-56 truncate font-medium hover:underline"
              title={`${order.supplier.name} · ${order.supplier.code}`}
            >
              {order.supplier.name}
            </Link>
            <div className="text-xs text-muted-foreground">{order.isInternational ? "International" : "Local"}</div>
          </div>
        ),
      },
      {
        id: "order",
        header: "Requisition",
        cell: (order) => (
          <DocumentLink permission="INTERNAL_REQUISITIONS.VIEW" to={`/internal-requisitions/${order.id}`}>
            {order.orderNumber}
          </DocumentLink>
        ),
      },
      {
        id: "purchaseOrder",
        header: "Purchase order",
        cell: ({ purchaseOrder, isInternational }) =>
          purchaseOrder ? (
            <DocumentLink
              permission="PURCHASE_ORDERS.VIEW"
              to={`/purchase-orders/${purchaseOrder.id}`}
              note={isPurchaseOrderCancelled(purchaseOrder.status) ? "cancelled" : undefined}
            >
              {purchaseOrder.purchaseOrderNumber}
            </DocumentLink>
          ) : (
            // International requisitions are received without one.
            <span className="text-xs text-muted-foreground">{isInternational ? "Not needed" : "Not yet"}</span>
          ),
      },
      {
        id: "goodsReceivedNote",
        header: "GRN",
        cell: ({ goodsReceivedNote }) =>
          goodsReceivedNote ? (
            <DocumentLink permission="GOODS_RECEIVED_NOTES.VIEW" to={`/goods-received-notes/${goodsReceivedNote.id}`}>
              {goodsReceivedNote.grnNumber}
            </DocumentLink>
          ) : (
            <span className="text-xs text-muted-foreground">Not yet</span>
          ),
      },
      {
        id: "supplierInvoice",
        header: "Supplier invoice",
        // Supplier invoice numbers are recorded with each delivery, so they open the GRN they were entered on.
        cell: ({ supplierInvoiceNumbers, goodsReceivedNote }) =>
          supplierInvoiceNumbers.length > 0 && goodsReceivedNote ? (
            <div className="flex max-w-48 flex-col gap-0.5">
              {supplierInvoiceNumbers.map((number) => (
                <DocumentLink
                  key={number}
                  permission="GOODS_RECEIVED_NOTES.VIEW"
                  to={`/goods-received-notes/${goodsReceivedNote.id}`}
                >
                  {number}
                </DocumentLink>
              ))}
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">Not yet</span>
          ),
      },
      {
        id: "received",
        header: "Received",
        cell: ({ quantities, lastReceivedDate }) =>
          quantities.ordered > 0 ? (
            <div className="whitespace-nowrap">
              <div className="tabular-nums">
                {quantities.received} of {quantities.ordered}
              </div>
              {lastReceivedDate && (
                <div className="text-xs text-muted-foreground">Last {format.date(lastReceivedDate)}</div>
              )}
            </div>
          ) : (
            <Empty />
          ),
      },
      {
        id: "total",
        header: "PO total",
        className: "text-right",
        cell: ({ purchaseOrder }) =>
          purchaseOrder ? <span className="tabular-nums">{format.money(purchaseOrder.grandTotal)}</span> : <Empty />,
      },
      {
        id: "progress",
        header: "Progress",
        cell: (order) => <LifecycleTrack steps={withStepLabels(order.steps)} slots={stepSlots} />,
      },
      {
        id: "status",
        header: "Status",
        cell: (order) => <LifecycleStage steps={withStepLabels(order.steps)} label={stageLabels[order.stage]} />,
      },
    ],
    [format],
  )

  return (
    <div className="space-y-5">
      <TopBarActions>
        <SearchInput placeholder="Number, supplier, invoice no., date…" />
      </TopBarActions>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Purchase overview</h1>
        <p className="text-sm text-muted-foreground">
          Every order from requisition to goods received, one line each, with where it is now.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <nav className={cn(glass, "flex gap-0.5 p-1")} aria-label="Show">
          {Object.entries(showLabels).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-current={show === value ? "page" : undefined}
              onClick={() => list.set("show", value === "all" ? undefined : value)}
              className={cn(
                "flex h-8 items-center rounded-lg px-3 text-sm whitespace-nowrap transition-colors",
                show === value
                  ? "bg-card font-semibold text-foreground shadow-sm"
                  : "font-medium text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </nav>
        <Select value={sort} onValueChange={(value) => list.set("sort", value === "requisition" ? undefined : value)}>
          <SelectTrigger className={cn(glass, "h-10")} aria-label="Sort by">
            <span className="text-muted-foreground">Sort by:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(sortLabels).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <BranchFilter filter={branch} className={cn(glass, "h-10 w-auto")} />
      </div>

      <PagedList
        query={orders}
        params={list}
        columns={columns}
        label="orders"
        filtered={show !== "all" || branch.branchId !== undefined}
        getKey={(order) => order.id}
        rowHref={(order) => `/purchase-overview/${order.id}`}
      />
    </div>
  )
}

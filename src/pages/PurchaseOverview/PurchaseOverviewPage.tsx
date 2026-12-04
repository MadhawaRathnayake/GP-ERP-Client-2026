import { useMemo } from "react"
import { Link } from "react-router-dom"

import { useFormat } from "@/app/settings"
import { BranchFilter } from "@/components/BranchFilter"
import { Empty } from "@/components/DetailCard"
import { DocumentLink } from "@/components/DocumentLink"
import { LifecycleHeader, LifecycleStage, LifecycleTrack } from "@/components/LifecycleBar"
import { PagedList, type PagedColumn } from "@/components/PagedList"
import { SearchInput } from "@/components/SearchInput"
import { TopBarActions } from "@/components/TopBarActions"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useBranchFilter, useListParams } from "@/lib/listParams"
import { isCancelled as isPurchaseOrderCancelled } from "@/pages/PurchaseOrders/types"

import { useProcurementOrders } from "./api"
import { showLabels, sortLabels, stageLabels, stepSlots, withStepLabels, type ProcurementOrderSummary } from "./types"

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
      {
        id: "order",
        header: "Requisition",
        cell: (order) => (
          <Link to={`/purchase-overview/${order.id}`} className="font-mono font-medium hover:underline">
            {order.orderNumber}
          </Link>
        ),
      },
      {
        id: "supplier",
        header: "Supplier",
        cell: ({ supplier }) => (
          <span className="block max-w-48 truncate" title={`${supplier.name} · ${supplier.code}`}>
            {supplier.name}
          </span>
        ),
      },
      {
        id: "purchaseOrder",
        header: "Purchase order",
        cell: ({ purchaseOrder, isInternational }) =>
          // International requisitions are received without one.
          isInternational ? (
            <span className="text-muted-foreground">International</span>
          ) : purchaseOrder ? (
            <DocumentLink
              permission="PURCHASE_ORDERS.VIEW"
              to={`/purchase-orders/${purchaseOrder.id}`}
              note={isPurchaseOrderCancelled(purchaseOrder.status) ? "cancelled" : undefined}
            >
              {purchaseOrder.purchaseOrderNumber}
            </DocumentLink>
          ) : (
            <Empty />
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
            <Empty />
          ),
      },
      {
        id: "supplierInvoice",
        header: "Supplier invoice",
        cell: ({ supplierInvoiceNumbers }) =>
          supplierInvoiceNumbers.length > 0 ? (
            <span className="block max-w-40 truncate font-mono" title={supplierInvoiceNumbers.join(", ")}>
              {supplierInvoiceNumbers.join(", ")}
            </span>
          ) : (
            <Empty />
          ),
      },
      {
        id: "received",
        header: "Received",
        cell: ({ quantities, lastReceivedDate }) =>
          quantities.ordered > 0 ? (
            <span className="tabular-nums" title={lastReceivedDate ? `Last received ${format.date(lastReceivedDate)}` : undefined}>
              {quantities.received} of {quantities.ordered}
            </span>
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
        header: <LifecycleHeader slots={stepSlots} />,
        // Takes the table's spare width, so the bar is as long as the screen allows.
        className: "w-full",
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
    <div className="space-y-4">
      <TopBarActions>
        {/* Hidden on phones: the search box needs the room, and the sidebar names the page. */}
        <h1 className="mr-2 hidden text-2xl font-semibold tracking-tight sm:block">Purchase overview</h1>
        <SearchInput placeholder="Number, supplier, invoice no., date…" />
      </TopBarActions>

      <div className="flex flex-wrap items-center gap-2">
        <Select value={sort} onValueChange={(value) => list.set("sort", value === "requisition" ? undefined : value)}>
          <SelectTrigger className="w-52" aria-label="Sort by">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(sortLabels).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                Sort: {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={show} onValueChange={(value) => list.set("show", value === "all" ? undefined : value)}>
          <SelectTrigger className="w-48" aria-label="Show">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(showLabels).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <BranchFilter filter={branch} />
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

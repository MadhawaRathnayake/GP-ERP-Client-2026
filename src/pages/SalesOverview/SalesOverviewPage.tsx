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
import { cn } from "@/lib/utils"
import { isCancelled as isInvoiceCancelled } from "@/pages/Invoices/types"

import { useSalesOrders } from "./api"
import { showLabels, sortLabels, stageLabels, stepSlots, withStepLabels, type SalesOrderSummary } from "./types"

// Every sales order from quotation to delivery, newest first. Searched, sorted and paged on the server.
export function SalesOverviewPage() {
  const format = useFormat()
  const list = useListParams()
  const sort = list.choice("sort", sortLabels, "order")
  const show = list.choice("show", showLabels, "all")
  const branch = useBranchFilter()
  const orders = useSalesOrders({
    q: list.search,
    sort,
    show,
    branch: branch.branchId,
    page: list.page,
    limit: list.limit,
  })

  const columns = useMemo<PagedColumn<SalesOrderSummary>[]>(
    () => [
      {
        id: "order",
        header: "Order",
        cell: (order) => (
          <Link to={`/sales-overview/${order.id}`} className="font-mono font-medium hover:underline">
            {order.orderNumber}
          </Link>
        ),
      },
      {
        id: "customer",
        header: "Customer",
        cell: ({ customer }) => (
          <span className="block max-w-48 truncate" title={`${customer.name} · ${customer.code}`}>
            {customer.name}
          </span>
        ),
      },
      {
        id: "quotation",
        header: "Quotation",
        cell: ({ quotation }) =>
          quotation ? (
            <DocumentLink permission="QUOTATIONS.VIEW" to={`/quotations/${quotation.id}`}>
              {quotation.quotationNumber}
            </DocumentLink>
          ) : (
            <Empty />
          ),
      },
      {
        id: "invoice",
        header: "Invoice",
        cell: ({ invoice }) =>
          invoice ? (
            <DocumentLink
              permission="INVOICES.VIEW"
              to={`/invoices/${invoice.id}`}
              note={isInvoiceCancelled(invoice.status) ? "cancelled" : invoice.status === "draft" ? "draft" : undefined}
            >
              {invoice.number}
            </DocumentLink>
          ) : (
            <Empty />
          ),
      },
      {
        id: "deliveryNote",
        header: "Delivery note",
        cell: ({ deliveryNote }) =>
          deliveryNote ? (
            <DocumentLink permission="DELIVERY_NOTES.VIEW" to={`/delivery-notes/${deliveryNote.id}`}>
              {deliveryNote.deliveryNoteNumber}
            </DocumentLink>
          ) : (
            <Empty />
          ),
      },
      {
        id: "invoiced",
        header: "Invoiced",
        cell: ({ invoice }) => (invoice?.finalizedAt ? format.date(invoice.finalizedAt) : <Empty />),
      },
      {
        id: "amount",
        header: "Amount",
        className: "text-right",
        // The quotation's total until there's an invoice, greyed so it reads as not final.
        cell: ({ amount }) => (
          <span
            className={cn("tabular-nums", amount.source === "quotation" && "text-muted-foreground")}
            title={amount.source === "invoice" ? "Invoice total" : "Quotation total, not invoiced yet"}
          >
            {format.money(amount.value)}
          </span>
        ),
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
        <h1 className="mr-2 hidden text-2xl font-semibold tracking-tight sm:block">Sales overview</h1>
        <SearchInput placeholder="Number, customer, date, amount…" />
      </TopBarActions>

      <div className="flex flex-wrap items-center gap-2">
        <Select value={sort} onValueChange={(value) => list.set("sort", value === "order" ? undefined : value)}>
          <SelectTrigger className="w-48" aria-label="Sort by">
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
        rowHref={(order) => `/sales-overview/${order.id}`}
      />
    </div>
  )
}

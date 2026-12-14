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
import { isCancelled as isInvoiceCancelled } from "@/pages/MoneyDocuments/Invoices/types"

import { useSalesOrders } from "./api"
import { showLabels, sortLabels, stageLabels, stepSlots, withStepLabels, type SalesOrderSummary } from "./types"

// The frosted look of the filter controls over the scene band.
const glass = "rounded-xl border border-foreground/10 bg-card/60 shadow-xs"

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
          <div className="min-w-0">
            <Link to={`/sales-overview/${order.id}`} className="font-mono font-medium hover:underline">
              {order.orderNumber}
            </Link>
            <div className="max-w-56 truncate text-xs text-muted-foreground" title={`${order.customer.name} · ${order.customer.code}`}>
              {order.customer.name}
            </div>
          </div>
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
            <div>
              <DocumentLink
                permission="INVOICES.VIEW"
                to={`/invoices/${invoice.id}`}
                note={isInvoiceCancelled(invoice.status) ? "cancelled" : invoice.status === "draft" ? "draft" : undefined}
              >
                {invoice.number}
              </DocumentLink>
              {invoice.finalizedAt && (
                <div className="text-xs text-muted-foreground">Invoiced {format.date(invoice.finalizedAt)}</div>
              )}
            </div>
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
        <SearchInput placeholder="Number, customer, date, amount…" />
      </TopBarActions>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Sales overview</h1>
        <p className="text-sm text-muted-foreground">
          Every sale from quotation to delivery, one line each, with where it is now.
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
        <Select value={sort} onValueChange={(value) => list.set("sort", value === "order" ? undefined : value)}>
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
        rowHref={(order) => `/sales-overview/${order.id}`}
      />
    </div>
  )
}

import { createColumnHelper } from "@tanstack/react-table"
import { CheckIcon, PlusIcon, XIcon } from "lucide-react"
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
import { typeLabels } from "@/pages/Quotations/types"

import { useInvoiceCount, useInvoiceSearch, useInvoices } from "./api"
import { invoiceNumberOf, isCancelled, statusLabels, type InvoiceStatus, type InvoiceSummary } from "./types"

const statusColours: Record<InvoiceStatus, string> = {
  draft: "text-status-open",
  paymentConfirmed: "text-status-confirmed",
  creditConfirmed: "text-status-confirmed",
  finalized: "text-status-done",
  cancelled: "text-destructive",
  cancelledAfterFinalized: "text-destructive",
}

export function InvoiceStatusLabel({ invoice }: { invoice: Pick<InvoiceSummary, "status"> }) {
  return <span className={cn("font-medium", statusColours[invoice.status])}>{statusLabels[invoice.status]}</span>
}

const progressSteps = ["Draft", "Finalized"]

// Where an invoice sits on the Draft → Finalized line, and its colours. A cancelled invoice stops in red at the step it
// had reached.
function progressOf({ status }: Pick<InvoiceSummary, "status">) {
  switch (status) {
    case "finalized":
      return { reached: 1, stopped: false, fill: "bg-status-done", text: "text-status-done", ring: "ring-status-done/25" }
    case "cancelledAfterFinalized":
      return { reached: 1, stopped: true, fill: "bg-destructive", text: "text-destructive", ring: "ring-destructive/25" }
    case "cancelled":
      return { reached: 0, stopped: true, fill: "bg-destructive", text: "text-destructive", ring: "ring-destructive/25" }
    default:
      return { reached: 0, stopped: false, fill: "bg-status-open", text: "text-status-open", ring: "ring-status-open/25" }
  }
}

// Milestone bar for an invoice's status, like QuotationProgress. compact = one line for the list; otherwise step names
// and the status below.
export function InvoiceProgress({
  invoice,
  compact = false,
}: {
  invoice: Pick<InvoiceSummary, "status">
  compact?: boolean
}) {
  const { reached, stopped, fill, text, ring } = progressOf(invoice)
  const label = statusLabels[invoice.status]
  const pending = stopped ? "bg-destructive/25" : "bg-muted-foreground/25"

  const bar = (
    <div className={cn("flex items-center", compact ? "w-16 shrink-0" : "w-full")} aria-hidden>
      {progressSteps.map((step, index) => (
        <div key={step} className={cn("flex items-center", index > 0 && "flex-1")}>
          {index > 0 && (
            <div className={cn("flex-1 rounded-full", compact ? "h-0.5" : "h-1", index <= reached ? fill : pending)} />
          )}
          <div
            className={cn(
              "flex shrink-0 items-center justify-center rounded-full text-background",
              compact ? "size-2.5" : "size-5",
              index <= reached ? fill : pending,
              index === reached && !compact && `ring-4 ${ring}`,
            )}
          >
            {!compact &&
              index <= reached &&
              (stopped && index === reached ? <XIcon className="size-3" /> : <CheckIcon className="size-3" />)}
          </div>
        </div>
      ))}
    </div>
  )

  if (compact) {
    return (
      <span className="flex items-center gap-3" title={label}>
        {bar}
        <span className={cn("font-medium", text)}>{label}</span>
      </span>
    )
  }

  return (
    <div className="space-y-2">
      {bar}
      <div className="flex justify-between text-sm text-muted-foreground">
        {progressSteps.map((step) => (
          <span key={step}>{step}</span>
        ))}
      </div>
      <p className="text-center text-sm">
        Status: <span className={cn("font-medium", text)}>{label}</span>
      </p>
    </div>
  )
}

const columnHelper = createColumnHelper<GridFeatures, InvoiceSummary>()

export function InvoicesPage() {
  const can = useCan()
  const format = useFormat()
  const invoices = useInvoices()
  const count = useInvoiceCount()
  const advanced = useAdvancedSearch()
  const branch = useBranchFilter()
  const found = useInvoiceSearch(advanced.query, { limit: advanced.limit })

  // Status is a searchable column, so typing "draft" or "cancelled" in the search box filters by it.
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor((invoice) => invoiceNumberOf(invoice), {
          id: "number",
          header: "Invoice No.",
          cell: (info) => (
            <Link to={`/invoices/${info.row.original.id}`} className="font-medium hover:underline">
              {info.getValue()}
            </Link>
          ),
        }),
        columnHelper.accessor((invoice) => invoice.quotation?.quotationNumber ?? "—", { id: "quotation", header: "Quotation No." }),
        columnHelper.accessor((invoice) => typeLabels[invoice.type], { id: "type", header: "Type" }),
        columnHelper.accessor((invoice) => `${invoice.customer.code} - ${invoice.customer.name}`, {
          id: "customer",
          header: "Customer",
        }),
        columnHelper.accessor("grandTotal", {
          header: "Amount",
          // A cancelled invoice is worth nothing; its amount stays on the detail page.
          cell: (info) =>
            isCancelled(info.row.original.status) ? (
              <span className="text-muted-foreground line-through">{format.money(info.getValue())}</span>
            ) : (
              format.money(info.getValue())
            ),
        }),
        // The date printed on the invoice: when it was finalized, else when the draft was made.
        columnHelper.accessor((invoice) => invoice.finalizedAt ?? invoice.createdAt, {
          id: "date",
          header: "Date",
          cell: (info) => format.date(info.getValue()),
        }),
        columnHelper.accessor((invoice) => statusLabels[invoice.status], {
          id: "status",
          header: "Status",
          cell: (info) => <InvoiceProgress invoice={info.row.original} compact />,
        }),
      ]),
    [format],
  )

  return (
    <div className="space-y-4">
      <TopBarActions>
        {/* Hidden on phones: the search box and button need the room, and the sidebar names the page. */}
        <h1 className="mr-2 hidden text-2xl font-semibold tracking-tight sm:block">Invoices</h1>
        <SearchInput placeholder="Search invoice or quotation no., customer, type, status…" />
        <AdvancedSearchButton search={advanced} />
        <BranchFilter filter={branch} />
        {/* Invoices are made from confirmed quotations; this is only for roles given INVOICES.CREATE_DIRECT. */}
        {can("INVOICES.CREATE_DIRECT") && (
          <TopBarButton tone="main" to="/invoices/create" icon={PlusIcon} label="Create new" />
        )}
        <ListWindowInfo loaded={invoices.data?.length} total={count.data} label="invoices" />
      </TopBarActions>
      <DataGrid
        columns={columns}
        query={invoices}
        found={found}
        rowFilter={branch.matches}
        label="invoices"
        getRowId={(invoice) => String(invoice.id)}
        rowHref={(invoice) => `/invoices/${invoice.id}`}
      />
    </div>
  )
}

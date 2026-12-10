import { createColumnHelper } from "@tanstack/react-table"
import { CheckIcon, PlusIcon, XIcon } from "lucide-react"
import { useMemo } from "react"
import { Link, useSearchParams } from "react-router-dom"

import { useCan } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { BranchFilter } from "@/components/BranchFilter"
import { DataGrid, type GridFeatures } from "@/components/DataGrid"
import { SearchInput } from "@/components/SearchInput"
import { AdvancedSearchButton, ListWindowInfo } from "@/components/TopBarButton"
import { TopBarActions } from "@/components/TopBarActions"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useAdvancedSearch, useBranchFilter } from "@/lib/listParams"
import { cn } from "@/lib/utils"

import { useInvoiceCount, useInvoiceSearch, useInvoices } from "./api"
import {
  invoiceNumberOf,
  isCancelled,
  paymentMethodLabels,
  statusLabels,
  type InvoiceStatus,
  type InvoiceSummary,
  type PaymentMethod,
} from "./types"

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

// The status tabs: each groups the statuses that belong together.
const groups = {
  draft: { label: "Draft", has: (status: InvoiceStatus) => status === "draft" },
  confirmed: {
    label: "Confirmed",
    has: (status: InvoiceStatus) => status === "paymentConfirmed" || status === "creditConfirmed",
  },
  finalized: { label: "Finalized", has: (status: InvoiceStatus) => status === "finalized" },
  cancelled: { label: "Cancelled", has: isCancelled },
}
type Group = keyof typeof groups
const groupKeys = Object.keys(groups) as Group[]

// The frosted look of the filter controls over the scene band.
const glass = "rounded-xl border border-foreground/10 bg-card/60 shadow-xs"

export function InvoicesPage() {
  const can = useCan()
  const format = useFormat()
  const invoices = useInvoices()
  const rows = invoices.data
  const count = useInvoiceCount()
  const advanced = useAdvancedSearch()
  const branch = useBranchFilter()
  const found = useInvoiceSearch(advanced.query, { limit: advanced.limit })

  // The filters live in the URL, like the search, so a filtered list can be shared and survives going back.
  const [searchParams, setSearchParams] = useSearchParams()
  const group = searchParams.get("status") as Group | null
  const payment = searchParams.get("payment") as PaymentMethod | null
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
    () => (invoice: InvoiceSummary) => branch.matches(invoice) && (!payment || invoice.paymentMethod === payment),
    [branch, payment],
  )
  const rowFilter = useMemo(
    () => (invoice: InvoiceSummary) =>
      (!group || !groups[group] || groups[group].has(invoice.status)) && matchesOthers(invoice),
    [group, matchesOthers],
  )
  const groupCount = (key: Group | undefined) =>
    rows?.filter((invoice) => (!key || groups[key].has(invoice.status)) && matchesOthers(invoice)).length

  // Status is a searchable column, so typing "draft" or "cancelled" in the search box filters by it.
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor((invoice) => invoiceNumberOf(invoice), {
          id: "number",
          header: "Invoice No.",
          cell: (info) => (
            <Link
              to={`/invoices/${info.row.original.id}`}
              className="inline-block rounded-md border bg-muted/50 px-2 py-1 font-mono text-xs font-medium tabular-nums hover:underline"
            >
              {info.getValue()}
            </Link>
          ),
        }),
        columnHelper.accessor((invoice) => invoice.quotation?.quotationNumber ?? "", {
          id: "quotation",
          header: "Quotation No.",
          cell: (info) =>
            info.getValue() ? (
              <span className="font-mono text-xs text-muted-foreground">{info.getValue()}</span>
            ) : (
              <span className="text-muted-foreground">—</span>
            ),
        }),
        columnHelper.accessor((invoice) => `${invoice.customer.code} - ${invoice.customer.name}`, {
          id: "customer",
          header: "Customer",
          cell: ({ row: { original: invoice } }) => (
            <div className="min-w-0">
              <div className="max-w-72 truncate font-medium" title={invoice.customer.name}>
                {invoice.customer.name}
              </div>
              <div className="text-xs text-muted-foreground">{invoice.customer.code}</div>
            </div>
          ),
        }),
        // The date printed on the invoice: when it was finalized, else when the draft was made.
        columnHelper.accessor((invoice) => invoice.finalizedAt ?? invoice.createdAt, {
          id: "date",
          header: "Date",
          cell: (info) => <span className="whitespace-nowrap">{format.date(info.getValue())}</span>,
        }),
        columnHelper.accessor("grandTotal", {
          header: () => <div className="text-right">Amount</div>,
          // A cancelled invoice is worth nothing; its amount stays on the detail page.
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
        columnHelper.accessor((invoice) => statusLabels[invoice.status], {
          id: "status",
          header: "Status",
          cell: (info) => <InvoiceProgress invoice={info.row.original} compact />,
        }),
      ]),
    [format],
  )

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <TopBarActions>
        <SearchInput placeholder="Search invoice or quotation no., customer…" />
        <AdvancedSearchButton search={advanced} />
        <ListWindowInfo loaded={rows?.length} total={count.data} label="invoices" />
      </TopBarActions>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Invoices</h1>
          <p className="text-sm text-muted-foreground">
            Sales invoices. Scan the serial numbers, then finalize to send the goods out.
          </p>
        </div>
        {/* Invoices are made from confirmed quotations; this is only for roles given INVOICES.CREATE_DIRECT. */}
        {can("INVOICES.CREATE_DIRECT") && (
          <Button variant="strong" className="h-10 px-4" asChild>
            <Link to="/invoices/create">
              <PlusIcon />
              New invoice
            </Link>
          </Button>
        )}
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

        <Select value={payment ?? "all"} onValueChange={(value) => setFilter("payment", value === "all" ? undefined : value)}>
          <SelectTrigger className={cn(glass, "h-10")} aria-label="Payment">
            <span className="text-muted-foreground">Payment:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any</SelectItem>
            {Object.entries(paymentMethodLabels).map(([value, label]) => (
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
        query={invoices}
        found={found}
        rowFilter={rowFilter}
        label="invoices"
        getRowId={(invoice) => String(invoice.id)}
        rowHref={(invoice) => `/invoices/${invoice.id}`}
      />
    </div>
  )
}

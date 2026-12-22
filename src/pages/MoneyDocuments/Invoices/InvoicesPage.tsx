import { createColumnHelper } from "@tanstack/react-table"
import { PlusIcon } from "lucide-react"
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
import { InvoiceProgress } from "./InvoiceStatus"
import { useInvoiceCount, useInvoiceSearch, useInvoices } from "./api"
import {
  hasCancelRequest,
  invoiceNumberOf,
  isCancelled,
  paymentMethodLabels,
  statusLabels,
  type InvoiceSummary,
  type PaymentMethod,
} from "./types"

const columnHelper = createColumnHelper<GridFeatures, InvoiceSummary>()

// The status tabs: each groups the statuses that belong together. Cancel requested: the ones waiting for an approver.
const groups = {
  draft: { label: "Draft", has: ({ status }: InvoiceSummary) => status === "draft" },
  prepared: { label: "Prepared", has: ({ status }: InvoiceSummary) => status === "prepared" },
  confirmed: {
    label: "Confirmed",
    has: ({ status }: InvoiceSummary) => status === "paymentConfirmed" || status === "creditConfirmed",
  },
  finalized: { label: "Finalized", has: ({ status }: InvoiceSummary) => status === "finalized" },
  cancelRequested: { label: "Cancel requested", has: hasCancelRequest },
  cancelled: { label: "Cancelled", has: ({ status }: InvoiceSummary) => isCancelled(status) },
}

const groupKeys = Object.keys(groups) as Group[]
// The frosted look of the filter controls over the scene band.
const glass = "rounded-xl border border-foreground/10 bg-card/60 shadow-xs"

type Group = keyof typeof groups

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
      (!group || !groups[group] || groups[group].has(invoice)) && matchesOthers(invoice),
    [group, matchesOthers],
  )
  const groupCount = (key: Group | undefined) =>
    rows?.filter((invoice) => (!key || groups[key].has(invoice)) && matchesOthers(invoice)).length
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

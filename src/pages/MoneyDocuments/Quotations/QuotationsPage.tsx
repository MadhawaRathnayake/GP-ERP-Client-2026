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
import { useQuotations, useQuotationCount, useQuotationSearch } from "./api"
import { isCancelled, type QuotationStatus, type QuotationSummary } from "./types"

// Where a status sits on the Created → Confirmed → Invoiced line, and its colours. A cancelled quotation stops in red
// at the step it had reached.
function progressOf(status: QuotationStatus) {
  switch (status) {
    case "invoiceCreated":
      return { reached: 2, stopped: false, fill: "bg-status-done", text: "text-status-done", ring: "ring-status-done/25" }
    case "paymentConfirmed":
    case "creditConfirmed":
    case "accepted":
      return {
        reached: 1,
        stopped: false,
        fill: "bg-status-confirmed",
        text: "text-status-confirmed",
        ring: "ring-status-confirmed/25",
      }
    case "cancelled":
    case "declined":
    case "rejected":
      return { reached: 0, stopped: true, fill: "bg-destructive", text: "text-destructive", ring: "ring-destructive/25" }
    case "cancelledAfterCredit":
    case "cancelledAfterPayment":
      return { reached: 1, stopped: true, fill: "bg-destructive", text: "text-destructive", ring: "ring-destructive/25" }
    case "cancelledAfterFinalized":
      return { reached: 2, stopped: true, fill: "bg-destructive", text: "text-destructive", ring: "ring-destructive/25" }
    // Expired is only a mark: the quotation is still open and can be confirmed.
    case "expired":
      return { reached: 0, stopped: false, fill: "bg-chart-3", text: "text-chart-3", ring: "ring-chart-3/25" }
    default:
      return { reached: 0, stopped: false, fill: "bg-status-open", text: "text-status-open", ring: "ring-status-open/25" }
  }
}

const statusLabels: Record<QuotationStatus, string> = {
  draft: "Draft",
  pending: "Pending approval",
  approved: "Approved",
  rejected: "Rejected",
  active: "Active",
  accepted: "Accepted",
  declined: "Declined",
  expired: "Expired",
  cancelled: "Cancelled",
  cancelledAfterCredit: "Cancelled after credit",
  cancelledAfterPayment: "Cancelled after payment",
  creditConfirmed: "Credit confirmed",
  paymentConfirmed: "Payment confirmed",
  invoiceCreated: "Invoice created",
  cancelledAfterFinalized: "Cancelled after invoiced",
}

const progressSteps = ["Created", "Confirmed", "Invoiced"]
const columnHelper = createColumnHelper<GridFeatures, QuotationSummary>()

// The status tabs: each groups the statuses a salesperson thinks of together.
const groups = {
  // Expired is only a mark: the quotation is still open work.
  active: { label: "Active", has: (status: QuotationStatus) => status === "active" || status === "expired" },
  confirmed: {
    label: "Confirmed",
    has: (status: QuotationStatus) => status === "paymentConfirmed" || status === "creditConfirmed" || status === "accepted",
  },
  invoiced: { label: "Invoiced", has: (status: QuotationStatus) => status === "invoiceCreated" },
  cancelled: {
    label: "Cancelled",
    has: (status: QuotationStatus) =>
      isCancelled(status) || status === "declined" || status === "rejected",
  },
}

const groupKeys = Object.keys(groups) as Group[]
// The frosted look of the filter controls over the scene band.
const glass = "rounded-xl border border-foreground/10 bg-card/60 shadow-xs"

type Group = keyof typeof groups

export function QuotationsPage() {
  const can = useCan()
  const format = useFormat()
  const quotations = useQuotations()

  const rows = quotations.data

  const count = useQuotationCount()

  const advanced = useAdvancedSearch()

  const branch = useBranchFilter()

  const found = useQuotationSearch(advanced.query, { limit: advanced.limit })

  // The filters live in the URL, like the search, so a filtered list can be shared and survives going back.
  const [searchParams, setSearchParams] = useSearchParams()

  const group = searchParams.get("status") as Group | null

  const manager = searchParams.get("manager")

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

  const managers = useMemo(
    () =>
      [...new Map(rows?.map((quotation) => [quotation.salesManagerId, quotation.salesManager.name])).entries()].sort(
        (a, b) => a[1].localeCompare(b[1]),
      ),
    [rows],
  )

  // Everything but the status, so each status tab can count what it would show.
  const matchesOthers = useMemo(
    () => (quotation: QuotationSummary) =>
      branch.matches(quotation) && (!manager || quotation.salesManagerId === manager),
    [branch, manager],
  )

  const rowFilter = useMemo(
    () => (quotation: QuotationSummary) =>
      (!group || !groups[group] || groups[group].has(quotation.status)) && matchesOthers(quotation),
    [group, matchesOthers],
  )

  const groupCount = (key: Group | undefined) =>
    rows?.filter((quotation) => (!key || groups[key].has(quotation.status)) && matchesOthers(quotation)).length

  // Status and sales manager are searchable columns, so the search box also filters by them.
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("quotationNumber", {
          id: "number",
          header: "No.",
          cell: (info) => (
            <Link
              to={`/quotations/${info.row.original.id}`}
              className="inline-block rounded-md border bg-muted/50 px-2 py-1 font-mono text-xs font-medium tabular-nums hover:underline"
            >
              {info.getValue()}
            </Link>
          ),
        }),
        columnHelper.accessor((quotation) => `${quotation.customer.code} - ${quotation.customer.name}`, {
          id: "customer",
          header: "Customer",
          cell: ({ row: { original: quotation } }) => (
            <div className="min-w-0">
              <div className="max-w-72 truncate font-medium" title={quotation.customer.name}>
                {quotation.customer.name}
              </div>
              <div className="text-xs text-muted-foreground">{quotation.customer.code}</div>
            </div>
          ),
        }),
        columnHelper.accessor((quotation) => quotation.salesManager.name, { id: "salesManager", header: "Sales manager" }),
        columnHelper.accessor("quotationDate", {
          header: "Date",
          cell: (info) => <span className="whitespace-nowrap">{format.date(info.getValue())}</span>,
        }),
        columnHelper.accessor("grandTotal", {
          header: () => <div className="text-right">Total</div>,
          // A cancelled quotation is worth nothing; its total stays on the detail page.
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
        columnHelper.accessor((quotation) => statusLabels[quotation.status], {
          id: "status",
          header: "Status",
          cell: (info) => (
            <QuotationProgress status={info.row.original.status} isDeleted={info.row.original.isDeleted} compact />
          ),
        }),
      ]),
    [format],
  )

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <TopBarActions>
        <SearchInput placeholder="Search number, customer, sales manager…" />
        <AdvancedSearchButton search={advanced} />
        <ListWindowInfo loaded={rows?.length} total={count.data} label="quotations" />
      </TopBarActions>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Quotations</h1>
        </div>
        {can("QUOTATIONS.CREATE") && (
          <Button variant="strong" className="h-10 px-4" asChild>
            <Link to="/quotations/create">
              <PlusIcon />
              New quotation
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
        <Select value={manager ?? "all"} onValueChange={(value) => setFilter("manager", value === "all" ? undefined : value)}>
          <SelectTrigger className={cn(glass, "h-10")} aria-label="Sales manager">
            <span className="text-muted-foreground">Sales manager:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            {managers.map(([id, name]) => (
              <SelectItem key={id} value={id}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <BranchFilter filter={branch} className={cn(glass, "h-10 w-auto")} />
      </div>
      <DataGrid
        columns={columns}
        query={quotations}
        found={found}
        rowFilter={rowFilter}
        label="quotations"
        getRowId={(quotation) => String(quotation.id)}
        rowHref={(quotation) => `/quotations/${quotation.id}`}
      />
    </div>
  )
}

// Milestone bar for a quotation's status. compact = one line for the list; otherwise step names and the status below.
export function QuotationProgress({
  status,
  isDeleted = false,
  compact = false,
}: {
  status: QuotationStatus
  isDeleted?: boolean
  compact?: boolean
}) {
  const { reached, stopped, fill, text, ring } = progressOf(status)

  const label = statusLabels[status] + (isDeleted ? " (deleted)" : "")

  const pending = stopped ? "bg-destructive/25" : "bg-muted-foreground/25"

  const confirmedLabel =
    status === "paymentConfirmed" || status === "cancelledAfterPayment"
      ? "Payment confirmed"
      : status === "creditConfirmed" || status === "cancelledAfterCredit"
        ? "Credit confirmed"
        : "Confirmed"

  const bar = (
    <div className={cn("flex items-center", compact ? "w-24 shrink-0" : "w-full")} aria-hidden>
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
      <span className={cn("flex items-center gap-3", isDeleted && "opacity-50")} title={label}>
        {bar}
        <span className={cn("font-medium", text)}>{label}</span>
      </span>
    )
  }

  return (
    <div className={cn("space-y-2", isDeleted && "opacity-50")}>
      {bar}
      <div className="grid grid-cols-3 text-sm text-muted-foreground">
        <span>{progressSteps[0]}</span>
        <span className="text-center">{confirmedLabel}</span>
        <span className="text-right">{progressSteps[2]}</span>
      </div>
      <p className="text-center text-sm">
        Status: <span className={cn("font-medium", text)}>{label}</span>
      </p>
    </div>
  )
}

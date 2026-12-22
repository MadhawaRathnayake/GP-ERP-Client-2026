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
import { useInternalRequisitions, useInternalRequisitionCount, useInternalRequisitionSearch } from "./api"
import { isCancelled, statusLabels, type InternalRequisitionStatus, type InternalRequisitionSummary } from "./types"

// Where an IR sits on the Created → Approved → Finalized (its PO or GRN made) line, and its colours. A rejected or
// cancelled IR stops in red at the step it had reached.
function progressOf(status: InternalRequisitionStatus) {
  switch (status) {
    case "poCreated":
    case "grnCreated":
      return { reached: 2, stopped: false, fill: "bg-status-done", text: "text-status-done", ring: "ring-status-done/25" }
    case "cancelledAfterFinalized":
      return { reached: 2, stopped: true, fill: "bg-destructive", text: "text-destructive", ring: "ring-destructive/25" }
    case "approved":
      return { reached: 1, stopped: false, fill: "bg-status-confirmed", text: "text-status-confirmed", ring: "ring-status-confirmed/25" }
    case "cancelledAfterApproved":
      return { reached: 1, stopped: true, fill: "bg-destructive", text: "text-destructive", ring: "ring-destructive/25" }
    case "rejected":
    case "cancelled":
      return { reached: 0, stopped: true, fill: "bg-destructive", text: "text-destructive", ring: "ring-destructive/25" }
    default:
      return { reached: 0, stopped: false, fill: "bg-status-open", text: "text-status-open", ring: "ring-status-open/25" }
  }
}

const statusColours: Record<InternalRequisitionStatus, string> = {
  pending: "text-status-open",
  approved: "text-status-confirmed",
  rejected: "text-destructive",
  poCreated: "text-status-done",
  grnCreated: "text-status-done",
  cancelled: "text-destructive",
  cancelledAfterApproved: "text-destructive",
  cancelledAfterFinalized: "text-destructive",
}

const allSteps = ["Created", "Approved", "Finalized"]
const columnHelper = createColumnHelper<GridFeatures, InternalRequisitionSummary>()

const groups = {
  pending: { label: "Pending", has: (status: InternalRequisitionStatus) => status === "pending" },
  approved: { label: "Approved", has: (status: InternalRequisitionStatus) => status === "approved" },
  finalized: { label: "Finalized", has: (status: InternalRequisitionStatus) => status === "poCreated" || status === "grnCreated" },
  rejected: { label: "Rejected", has: (status: InternalRequisitionStatus) => status === "rejected" },
  cancelled: { label: "Cancelled", has: isCancelled },
}

const groupKeys = Object.keys(groups) as Group[]
const reachLabels = { local: "Local", international: "International" }
// The frosted look of the filter controls over the scene band.
const glass = "rounded-xl border border-foreground/10 bg-card/60 shadow-xs"

type Group = keyof typeof groups

export function InternalRequisitionsPage() {
  const can = useCan()
  const format = useFormat()
  const requisitions = useInternalRequisitions()

  const rows = requisitions.data

  const count = useInternalRequisitionCount()
  const advanced = useAdvancedSearch()
  const branch = useBranchFilter()
  const found = useInternalRequisitionSearch(advanced.query, { limit: advanced.limit })
  // The filters live in the URL, like the search, so a filtered list can be shared and survives going back.
  const [searchParams, setSearchParams] = useSearchParams()

  const group = searchParams.get("status") as Group | null

  const reach = searchParams.get("reach")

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
    () => (ir: InternalRequisitionSummary) =>
      branch.matches(ir) && (!reach || (reach === "international") === ir.isInternational),
    [branch, reach],
  )

  const rowFilter = useMemo(
    () => (ir: InternalRequisitionSummary) =>
      (!group || !groups[group] || groups[group].has(ir.status)) && matchesOthers(ir),
    [group, matchesOthers],
  )

  const groupCount = (key: Group | undefined) =>
    rows?.filter((ir) => (!key || groups[key].has(ir.status)) && matchesOthers(ir)).length

  // Status is a searchable column, so typing "pending" in the search box shows only those.
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("internalRequisitionNumber", {
          header: "IR No.",
          cell: (info) => (
            <Link
              to={`/internal-requisitions/${info.row.original.id}`}
              className="inline-block rounded-md border bg-muted/50 px-2 py-1 font-mono text-xs font-medium tabular-nums hover:underline"
            >
              {info.getValue()}
            </Link>
          ),
        }),
        columnHelper.accessor((ir) => `${ir.supplier.code} - ${ir.supplier.name}`, {
          id: "supplier",
          header: "Supplier",
          cell: ({ row: { original: ir } }) => (
            <div className="min-w-0">
              <div className="max-w-72 truncate font-medium" title={ir.supplier.name}>
                {ir.supplier.name}
              </div>
              <div className="text-xs text-muted-foreground">
                {ir.supplier.code} · {ir.isInternational ? "International" : "Local"}
              </div>
            </div>
          ),
        }),
        columnHelper.accessor((ir) => ir.creator?.name ?? "—", { id: "preparedBy", header: "Prepared by" }),
        columnHelper.accessor("createdAt", {
          header: "Date",
          cell: (info) => <span className="whitespace-nowrap">{format.date(info.getValue())}</span>,
        }),
        columnHelper.accessor((ir) => ir.eta ?? "", {
          id: "eta",
          header: "ETA",
          cell: (info) =>
            info.getValue() ? (
              <span className="whitespace-nowrap">{format.date(info.getValue())}</span>
            ) : (
              <span className="text-muted-foreground">—</span>
            ),
        }),
        columnHelper.accessor((ir) => statusLabels[ir.status], {
          id: "status",
          header: "Status",
          cell: (info) => <InternalRequisitionProgress status={info.row.original.status} compact />,
        }),
      ]),
    [format],
  )

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <TopBarActions>
        <SearchInput placeholder="Search IR no., supplier, prepared by…" />
        <AdvancedSearchButton search={advanced} />
        <ListWindowInfo loaded={rows?.length} total={count.data} label="internal requisitions" />
      </TopBarActions>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Internal requisitions</h1>
        </div>
        {can("INTERNAL_REQUISITIONS.CREATE") && (
          <Button variant="strong" className="h-10 px-4" asChild>
            <Link to="/internal-requisitions/create">
              <PlusIcon />
              New requisition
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
        <Select value={reach ?? "all"} onValueChange={(value) => setFilter("reach", value === "all" ? undefined : value)}>
          <SelectTrigger className={cn(glass, "h-10")} aria-label="Local or international">
            <span className="text-muted-foreground">Supplier:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any</SelectItem>
            {Object.entries(reachLabels).map(([value, label]) => (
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
        query={requisitions}
        found={found}
        rowFilter={rowFilter}
        label="internal requisitions"
        getRowId={(ir) => String(ir.id)}
        rowHref={(ir) => `/internal-requisitions/${ir.id}`}
      />
    </div>
  )
}

export function InternalRequisitionStatusLabel({ status }: { status: InternalRequisitionStatus }) {
  return <span className={cn("font-medium", statusColours[status])}>{statusLabels[status]}</span>
}

// Milestone bar for an IR's status, like QuotationProgress. compact = one line for the list; otherwise step names and
// the status below. An IR saved while approval was off (approvedAutomatically, known on the detail) has no Approved step.
export function InternalRequisitionProgress({
  status,
  compact = false,
  approvedAutomatically = false,
}: {
  status: InternalRequisitionStatus
  compact?: boolean
  approvedAutomatically?: boolean
}) {
  const progress = progressOf(status)
  const { stopped, fill, text, ring } = progress
  const label = statusLabels[status]
  const progressSteps = approvedAutomatically ? allSteps.filter((step) => step !== "Approved") : allSteps
  const reached = approvedAutomatically && progress.reached > 0 ? progress.reached - 1 : progress.reached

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

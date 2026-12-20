import { createColumnHelper } from "@tanstack/react-table"
import { CheckIcon, XIcon } from "lucide-react"
import { useMemo } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { useFormat } from "@/app/settings"
import { BranchFilter } from "@/components/BranchFilter"
import { DataGrid, type GridFeatures } from "@/components/DataGrid"
import { DocumentLink } from "@/components/DocumentLink"
import { SearchInput } from "@/components/SearchInput"
import { AdvancedSearchButton, ListWindowInfo } from "@/components/TopBarButton"
import { TopBarActions } from "@/components/TopBarActions"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useAdvancedSearch, useBranchFilter } from "@/lib/listParams"
import { cn } from "@/lib/utils"
import { useWarehouses } from "@/pages/Admin/api"
import { useDeliveryNotes, useDeliveryNoteCount, useDeliveryNoteSearch } from "./api"
import { deliveryNoteStatusLabels, issuerName, verifierName, type DeliveryNoteStatus, type DeliveryNoteSummary } from "./types"

// Where a note sits on the Draft → Verified (item verifier added) → Issued (item issuer added) line, and its colours.
// A cancelled note stops in red at the step it had reached. (An imported issued note may have names but no users.)
function progressOf({ status, itemVerifierId, itemIssuerId }: ProgressNote) {
  const reached = status === "issued" || itemIssuerId ? 2 : itemVerifierId ? 1 : 0
  if (status === "cancelled") {
    return { reached, stopped: true, fill: "bg-destructive", text: "text-destructive", ring: "ring-destructive/25" }
  }
  if (reached === 2) {
    return { reached, stopped: false, fill: "bg-status-done", text: "text-status-done", ring: "ring-status-done/25" }
  }
  if (reached === 1) {
    return { reached, stopped: false, fill: "bg-status-confirmed", text: "text-status-confirmed", ring: "ring-status-confirmed/25" }
  }
  return { reached, stopped: false, fill: "bg-status-open", text: "text-status-open", ring: "ring-status-open/25" }
}

const statusColours: Record<DeliveryNoteStatus, string> = {
  draft: "text-status-open",
  issued: "text-status-done",
  cancelled: "text-destructive",
}

const progressSteps = ["Draft", "Verified", "Issued"]
const columnHelper = createColumnHelper<GridFeatures, DeliveryNoteSummary>()

// The steps of the progress bar: a draft waits for its verifier, then its issuer.
const groups = {
  toVerify: { label: "To verify", has: (note: DeliveryNoteSummary) => note.status === "draft" && !note.itemVerifierId },
  toIssue: { label: "To issue", has: (note: DeliveryNoteSummary) => note.status === "draft" && !!note.itemVerifierId },
  issued: { label: "Issued", has: (note: DeliveryNoteSummary) => note.status === "issued" },
  cancelled: { label: "Cancelled", has: (note: DeliveryNoteSummary) => note.status === "cancelled" },
}

const groupKeys = Object.keys(groups) as Group[]
// The frosted look of the filter controls over the scene band.
const glass = "rounded-xl border border-foreground/10 bg-card/60 shadow-xs"

type ProgressNote = Pick<DeliveryNoteSummary, "status" | "itemVerifierId" | "itemIssuerId">
type Group = keyof typeof groups

// Notes are made by finalizing an invoice, so there's no Create button.
export function DeliveryNotesPage() {
  const format = useFormat()
  const notes = useDeliveryNotes()

  const rows = notes.data

  const count = useDeliveryNoteCount()
  const advanced = useAdvancedSearch()
  const branch = useBranchFilter()
  const found = useDeliveryNoteSearch(advanced.query, { limit: advanced.limit })
  const warehouses = useWarehouses()
  // The filters live in the URL, like the search, so a filtered list can be shared and survives going back.
  const [searchParams, setSearchParams] = useSearchParams()

  const group = searchParams.get("status") as Group | null

  const warehouse = searchParams.get("warehouse")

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

  const warehouseNames = useMemo(
    () => new Map(warehouses.data?.map((item) => [item.id, item.name])),
    [warehouses.data],
  )

  // Everything but the status, so each status tab can count what it would show.
  const matchesOthers = useMemo(
    () => (note: DeliveryNoteSummary) =>
      branch.matches(note) && (!warehouse || String(note.warehouseId) === warehouse),
    [branch, warehouse],
  )

  const rowFilter = useMemo(
    () => (note: DeliveryNoteSummary) => (!group || !groups[group] || groups[group].has(note)) && matchesOthers(note),
    [group, matchesOthers],
  )

  const groupCount = (key: Group | undefined) =>
    rows?.filter((note) => (!key || groups[key].has(note)) && matchesOthers(note)).length

  // Status is a searchable column, so typing "draft" in the search box shows only the drafts.
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("deliveryNoteNumber", {
          header: "Delivery note No.",
          cell: (info) => (
            <Link
              to={`/delivery-notes/${info.row.original.id}`}
              className="inline-block rounded-md border bg-muted/50 px-2 py-1 font-mono text-xs font-medium tabular-nums hover:underline"
            >
              {info.getValue()}
            </Link>
          ),
        }),
        columnHelper.accessor((note) => note.invoice.invoiceNumber ?? "", {
          id: "invoice",
          header: "Invoice No.",
          // /invoices/:id sends a repair's or warranty claim's invoice on to its own page.
          cell: (info) =>
            info.getValue() ? (
              <DocumentLink permission="INVOICES.VIEW" to={`/invoices/${info.row.original.invoice.id}`}>
                {info.getValue()}
              </DocumentLink>
            ) : (
              <span className="text-muted-foreground">—</span>
            ),
        }),
        columnHelper.accessor((note) => `${note.invoice.customer.code} - ${note.invoice.customer.name}`, {
          id: "customer",
          header: "Customer",
          cell: ({ row: { original: note } }) => (
            <div className="min-w-0">
              <div className="max-w-72 truncate font-medium" title={note.invoice.customer.name}>
                {note.invoice.customer.name}
              </div>
              <div className="text-xs text-muted-foreground">{note.invoice.customer.code}</div>
            </div>
          ),
        }),
        columnHelper.accessor("createdAt", {
          header: "Date",
          cell: (info) => <span className="whitespace-nowrap">{format.date(info.getValue())}</span>,
        }),
        columnHelper.accessor((note) => (note.warehouseId ? (warehouseNames.get(note.warehouseId) ?? "") : ""), {
          id: "warehouse",
          header: "Warehouse",
          cell: (info) => info.getValue() || <span className="text-muted-foreground">—</span>,
        }),
        columnHelper.accessor((note) => `${verifierName(note)} ${issuerName(note)}`, {
          id: "people",
          header: "Verified / issued by",
          cell: ({ row: { original: note } }) => (
            <div className="whitespace-nowrap">
              <div>{verifierName(note)}</div>
              <div className="text-xs text-muted-foreground">{issuerName(note)}</div>
            </div>
          ),
        }),
        // The label the progress bar shows, so "verified" can be searched too.
        columnHelper.accessor((note) => (note.status === "draft" && note.itemVerifierId ? "Verified" : deliveryNoteStatusLabels[note.status]), {
          id: "status",
          header: "Status",
          cell: (info) => <DeliveryNoteProgress note={info.row.original} compact />,
        }),
      ]),
    [format, warehouseNames],
  )

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <TopBarActions>
        <SearchInput placeholder="Search delivery note or invoice no., customer…" />
        <AdvancedSearchButton search={advanced} />
        <ListWindowInfo loaded={rows?.length} total={count.data} label="delivery notes" />
      </TopBarActions>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Delivery notes</h1>
        <p className="text-sm text-muted-foreground">
          Goods leaving the warehouse. Each one comes from a finalized invoice: verify the items, then issue them.
        </p>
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
        <Select value={warehouse ?? "all"} onValueChange={(value) => setFilter("warehouse", value === "all" ? undefined : value)}>
          <SelectTrigger className={cn(glass, "h-10")} aria-label="Warehouse">
            <span className="text-muted-foreground">Warehouse:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any</SelectItem>
            {warehouses.data?.map((item) => (
              <SelectItem key={item.id} value={String(item.id)}>
                {item.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <BranchFilter filter={branch} className={cn(glass, "h-10 w-auto")} />
      </div>
      <DataGrid
        columns={columns}
        query={notes}
        found={found}
        rowFilter={rowFilter}
        label="delivery notes"
        getRowId={(note) => String(note.id)}
        rowHref={(note) => `/delivery-notes/${note.id}`}
      />
    </div>
  )
}

export function DeliveryNoteStatusLabel({ status }: { status: DeliveryNoteStatus }) {
  return <span className={cn("font-medium", statusColours[status])}>{deliveryNoteStatusLabels[status]}</span>
}

// Milestone bar for a note's status, like QuotationProgress. compact = one line for the list; otherwise step names and
// the status below.
export function DeliveryNoteProgress({ note, compact = false }: { note: ProgressNote; compact?: boolean }) {
  const { reached, stopped, fill, text, ring } = progressOf(note)

  // A draft with its verifier is waiting for the issuer.
  const label = note.status === "draft" && reached === 1 ? "Verified" : deliveryNoteStatusLabels[note.status]

  const pending = stopped ? "bg-destructive/25" : "bg-muted-foreground/25"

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
      <span className="flex items-center gap-3" title={label}>
        {bar}
        <span className={cn("font-medium", text)}>{label}</span>
      </span>
    )
  }

  return (
    <div className="space-y-2">
      {bar}
      <div className="grid grid-cols-3 text-sm text-muted-foreground">
        <span>{progressSteps[0]}</span>
        <span className="text-center">{progressSteps[1]}</span>
        <span className="text-right">{progressSteps[2]}</span>
      </div>
      <p className="text-center text-sm">
        Status: <span className={cn("font-medium", text)}>{label}</span>
      </p>
    </div>
  )
}

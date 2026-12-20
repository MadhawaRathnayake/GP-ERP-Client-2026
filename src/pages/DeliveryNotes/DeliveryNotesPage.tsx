import { createColumnHelper } from "@tanstack/react-table"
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
import { DeliveryNoteProgress } from "./DeliveryNoteStatus"
import { useDeliveryNotes, useDeliveryNoteCount, useDeliveryNoteSearch } from "./api"
import { deliveryNoteStatusLabels, issuerName, verifierName, type DeliveryNoteSummary } from "./types"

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

type Group = keyof typeof groups

// Notes are made by finalizing an invoice, so there's no Create button.
export function DeliveryNotesPage() {
  const format = useFormat()
  const notes = useDeliveryNotes()
  const count = useDeliveryNoteCount()
  const advanced = useAdvancedSearch()
  const branch = useBranchFilter()
  const found = useDeliveryNoteSearch(advanced.query, { limit: advanced.limit })
  const warehouses = useWarehouses()
  // The filters live in the URL, like the search, so a filtered list can be shared and survives going back.
  const [searchParams, setSearchParams] = useSearchParams()

  const rows = notes.data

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

import { createColumnHelper } from "@tanstack/react-table"
import { PlusIcon } from "lucide-react"
import { useMemo } from "react"
import { Link } from "react-router-dom"
import { useCan } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { BranchFilter } from "@/components/BranchFilter"
import { DataGrid, type GridFeatures } from "@/components/DataGrid"
import { Button } from "@/components/ui/button"
import { SearchInput } from "@/components/SearchInput"
import { StatusPill } from "@/components/StatusPill"
import { AdvancedSearchButton, ListWindowInfo } from "@/components/TopBarButton"
import { TopBarActions } from "@/components/TopBarActions"
import { useAdvancedSearch, useBranchFilter } from "@/lib/listParams"
import { cn } from "@/lib/utils"
import { useRepairReceivedNoteCount, useRepairReceivedNoteSearch, useRepairReceivedNotes } from "./api"
import { customerNameOf, statusLabels, type RepairReceivedNoteStatus, type RepairReceivedNoteSummary } from "./types"

const statusColours: Record<RepairReceivedNoteStatus, string> = {
  received: "text-status-open",
  repairConfirmed: "text-status-confirmed",
  repairCreated: "text-status-confirmed",
  repairCompleted: "text-status-done",
  issued: "text-status-done",
  cancelled: "text-muted-foreground",
}

const columnHelper = createColumnHelper<GridFeatures, RepairReceivedNoteSummary>()

export function RepairReceivedNotesPage() {
  const can = useCan()
  const format = useFormat()
  const notes = useRepairReceivedNotes()
  const count = useRepairReceivedNoteCount()
  const advanced = useAdvancedSearch()
  const branch = useBranchFilter()
  const found = useRepairReceivedNoteSearch(advanced.query, { limit: advanced.limit })

  // The items' models and serials are searchable columns, so a serial typed in the box finds its note.
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("repairReceivedNoteNumber", {
          header: "RRN No.",
          cell: (info) => (
            <Link to={`/repair-received-notes/${info.row.original.id}`} className="font-medium hover:underline">
              {info.getValue()}
            </Link>
          ),
        }),
        columnHelper.accessor("receivedAt", { header: "Received", cell: (info) => format.date(info.getValue()) }),
        // Also holds who brought it in, so the search finds a note by that person's name or phone.
        columnHelper.accessor((note) => [customerNameOf(note), note.requesterName, note.requesterPhone].filter(Boolean).join(" "), {
          id: "customer",
          header: "Customer",
          cell: (info) => {
            const note = info.row.original
            return (
              <div className="max-w-64 whitespace-normal">
                {customerNameOf(note)}
                {note.isNonGp && (
                  <span className="ml-2">
                    <StatusPill>Non-GP</StatusPill>
                  </span>
                )}
                {note.requesterName && <p className="text-xs text-muted-foreground">Brought in by {note.requesterName}</p>}
              </div>
            )
          },
        }),
        columnHelper.accessor((note) => note.items.map((item) => [item.model, item.serialNumber].filter(Boolean).join(" ")).join(", "), {
          id: "items",
          header: "Items",
          cell: (info) => (
            <ul className="max-w-80 space-y-0.5 whitespace-normal">
              {info.row.original.items.map((item, index) => (
                <li key={index}>
                  {item.model}
                  {item.serialNumber && <span className="ml-1 font-mono text-xs text-muted-foreground">{item.serialNumber}</span>}
                </li>
              ))}
            </ul>
          ),
        }),
        columnHelper.accessor((note) => note.oldInvoiceNumber ?? "", { id: "invoice", header: "Invoice", cell: (info) => info.getValue() || "—" }),
        columnHelper.accessor((note) => note.receivedBy.name, { id: "receivedBy", header: "Received by" }),
        columnHelper.accessor((note) => statusLabels[note.status], {
          id: "status",
          header: "Status",
          cell: (info) => <RepairReceivedNoteStatusLabel status={info.row.original.status} />,
        }),
      ]),
    [format],
  )

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <TopBarActions>
        <SearchInput placeholder="Search RRN no., customer, who brought it, model, serial…" />
        <AdvancedSearchButton search={advanced} />
        <BranchFilter filter={branch} />
        <ListWindowInfo loaded={notes.data?.length} total={count.data} label="repair received notes" />
      </TopBarActions>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Repair received notes</h1>
        {can("REPAIR_RECEIVED_NOTES.CREATE") && (
          <Button variant="strong" className="h-10 px-4" asChild>
            <Link to="/repair-received-notes/create">
              <PlusIcon />
              New repair received note
            </Link>
          </Button>
        )}
      </div>
      <DataGrid
        columns={columns}
        query={notes}
        found={found}
        rowFilter={branch.matches}
        label="repair received notes"
        getRowId={(note) => String(note.id)}
        rowHref={(note) => `/repair-received-notes/${note.id}`}
      />
    </div>
  )
}

export function RepairReceivedNoteStatusLabel({ status }: { status: RepairReceivedNoteStatus }) {
  return <span className={cn("font-medium", statusColours[status])}>{statusLabels[status]}</span>
}

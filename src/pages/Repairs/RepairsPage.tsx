import { createColumnHelper } from "@tanstack/react-table"
import { useMemo } from "react"
import { Link } from "react-router-dom"

import { useFormat } from "@/app/settings"
import { BranchFilter } from "@/components/BranchFilter"
import { DataGrid, type GridFeatures } from "@/components/DataGrid"
import { DocumentLink } from "@/components/DocumentLink"
import { SearchInput } from "@/components/SearchInput"
import { StatusPill } from "@/components/StatusPill"
import { AdvancedSearchButton, ListWindowInfo } from "@/components/TopBarButton"
import { TopBarActions } from "@/components/TopBarActions"
import { useAdvancedSearch, useBranchFilter } from "@/lib/listParams"
import { cn } from "@/lib/utils"

import { useRepairCount, useRepairSearch, useRepairs } from "./api"
import { repairCustomerName, statusLabels, type RepairStatus, type RepairSummary } from "./types"

const statusColours: Record<RepairStatus, string> = {
  inProgress: "text-status-open",
  completed: "text-status-done",
  issued: "text-status-done",
  cancelled: "text-muted-foreground",
}

const columnHelper = createColumnHelper<GridFeatures, RepairSummary>()

// No Create button: a repair is made from its repair received note once the repair is confirmed.
export function RepairsPage() {
  const format = useFormat()
  const repairs = useRepairs()
  const count = useRepairCount()
  const advanced = useAdvancedSearch()
  const branch = useBranchFilter()
  const found = useRepairSearch(advanced.query, { limit: advanced.limit })

  // The items' models and serials are searchable columns, so a serial typed in the box finds its repair.
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("repairNumber", {
          header: "Repair No.",
          cell: (info) => (
            <Link to={`/repairs/${info.row.original.id}`} className="font-medium hover:underline">
              {info.getValue()}
            </Link>
          ),
        }),
        columnHelper.accessor("reportDate", { header: "Report date", cell: (info) => format.date(info.getValue()) }),
        columnHelper.accessor((repair) => repair.repairReceivedNote.repairReceivedNoteNumber, {
          id: "note",
          header: "RRN No.",
          cell: (info) => (
            <DocumentLink permission="REPAIR_RECEIVED_NOTES.VIEW" to={`/repair-received-notes/${info.row.original.repairReceivedNoteId}`}>
              {info.getValue()}
            </DocumentLink>
          ),
        }),
        columnHelper.accessor((repair) => `${repair.repairReceivedNote.customer?.code ?? ""} ${repairCustomerName(repair)}`, {
          id: "customer",
          header: "Customer",
          cell: (info) => (
            <div className="max-w-64 whitespace-normal">
              {repairCustomerName(info.row.original)}
              {info.row.original.repairReceivedNote.isNonGp && (
                <span className="ml-2">
                  <StatusPill>Non-GP</StatusPill>
                </span>
              )}
            </div>
          ),
        }),
        columnHelper.accessor(
          (repair) => repair.repairReceivedNote.items.map((item) => [item.model, item.serialNumber].filter(Boolean).join(" ")).join(", "),
          {
            id: "items",
            header: "Items",
            cell: (info) => (
              <ul className="max-w-80 space-y-0.5 whitespace-normal">
                {info.row.original.repairReceivedNote.items.map((item, index) => (
                  <li key={index}>
                    {item.model}
                    {item.serialNumber && <span className="ml-1 font-mono text-xs text-muted-foreground">{item.serialNumber}</span>}
                  </li>
                ))}
              </ul>
            ),
          },
        ),
        columnHelper.accessor((repair) => repair.technician.name, { id: "technician", header: "Technician" }),
        columnHelper.accessor((repair) => repair.serviceCharge ?? -1, {
          id: "serviceCharge",
          header: "Service charge",
          cell: (info) => {
            const charge = info.row.original.serviceCharge
            return <span className="tabular-nums">{charge === null ? "—" : format.money(charge)}</span>
          },
        }),
        columnHelper.accessor((repair) => statusLabels[repair.status], {
          id: "status",
          header: "Status",
          cell: (info) => <span className={cn("font-medium", statusColours[info.row.original.status])}>{info.getValue()}</span>,
        }),
      ]),
    [format],
  )

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <TopBarActions>
        <SearchInput placeholder="Search repair no., RRN no., customer, model, serial…" />
        <AdvancedSearchButton search={advanced} />
        <BranchFilter filter={branch} />
        <ListWindowInfo loaded={repairs.data?.length} total={count.data} label="repairs" />
      </TopBarActions>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Repairs</h1>
        <p className="text-sm text-muted-foreground">The work done on items brought in: parts, service charge, then the repair invoice.</p>
      </div>

      <DataGrid
        columns={columns}
        query={repairs}
        found={found}
        rowFilter={branch.matches}
        label="repairs"
        getRowId={(repair) => String(repair.id)}
        rowHref={(repair) => `/repairs/${repair.id}`}
      />
    </div>
  )
}

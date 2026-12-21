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
import { useTroubleshootCount, useTroubleshootSearch, useTroubleshoots } from "./api"
import { customerNameOf, statusLabels, type TroubleshootStatus, type TroubleshootSummary } from "./types"

const statusColours: Record<TroubleshootStatus, string> = {
  inProgress: "text-status-open",
  replacementConfirmed: "text-status-confirmed",
  emailSent: "text-status-confirmed",
  invoiced: "text-status-confirmed",
  issued: "text-status-done",
  cancelled: "text-muted-foreground",
}

const columnHelper = createColumnHelper<GridFeatures, TroubleshootSummary>()

export function TroubleshootsPage() {
  const can = useCan()
  const format = useFormat()
  const troubleshoots = useTroubleshoots()
  const count = useTroubleshootCount()
  const advanced = useAdvancedSearch()
  const branch = useBranchFilter()
  const found = useTroubleshootSearch(advanced.query, { limit: advanced.limit })
  // The unit's model and serial and the manufacturer's reference are searchable columns, so either typed in the box
  // finds the claim.
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("troubleshootNumber", {
          header: "TS No.",
          cell: (info) => (
            <Link to={`/troubleshoots/${info.row.original.id}`} className="font-medium hover:underline">
              {info.getValue()}
            </Link>
          ),
        }),
        columnHelper.accessor("reportedAt", { header: "Reported", cell: (info) => format.date(info.getValue()) }),
        columnHelper.accessor((troubleshoot) => customerNameOf(troubleshoot), {
          id: "customer",
          header: "Customer",
          cell: (info) => (
            <div className="max-w-64 whitespace-normal">
              {info.getValue()}
              {info.row.original.isNonGp && (
                <span className="ml-2">
                  <StatusPill>Non-GP</StatusPill>
                </span>
              )}
            </div>
          ),
        }),
        columnHelper.accessor("installerName", {
          header: "Installer",
          cell: (info) => <div className="max-w-56 whitespace-normal">{info.getValue()}</div>,
        }),
        columnHelper.accessor((troubleshoot) => [troubleshoot.model, troubleshoot.serialNumber].filter(Boolean).join(" "), {
          id: "unit",
          header: "Faulty unit",
          cell: (info) => (
            <div className="max-w-72 whitespace-normal">
              {info.row.original.model}
              {info.row.original.serialNumber && (
                <span className="block font-mono text-xs text-muted-foreground">{info.row.original.serialNumber}</span>
              )}
            </div>
          ),
        }),
        columnHelper.accessor((troubleshoot) => troubleshoot.oldInvoiceNumber ?? "", {
          id: "invoice",
          header: "Invoice",
          cell: (info) => info.getValue() || "—",
        }),
        columnHelper.accessor((troubleshoot) => troubleshoot.manufacturerReference ?? "", {
          id: "reference",
          header: "Manufacturer ref.",
          cell: (info) => info.getValue() || "—",
        }),
        columnHelper.accessor((troubleshoot) => statusLabels[troubleshoot.status], {
          id: "status",
          header: "Status",
          cell: (info) => (
            <span className={cn("font-medium", statusColours[info.row.original.status])}>{info.getValue()}</span>
          ),
        }),
      ]),
    [format],
  )

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <TopBarActions>
        <SearchInput placeholder="Search TS no., customer, installer, model, serial…" />
        <AdvancedSearchButton search={advanced} />
        <BranchFilter filter={branch} />
        <ListWindowInfo loaded={troubleshoots.data?.length} total={count.data} label="troubleshoots" />
      </TopBarActions>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Troubleshoots</h1>
        {can("TROUBLESHOOTS.CREATE") && (
          <Button variant="strong" className="h-10 px-4" asChild>
            <Link to="/troubleshoots/create">
              <PlusIcon />
              New troubleshoot
            </Link>
          </Button>
        )}
      </div>
      <DataGrid
        columns={columns}
        query={troubleshoots}
        found={found}
        rowFilter={branch.matches}
        label="troubleshoots"
        getRowId={(troubleshoot) => String(troubleshoot.id)}
        rowHref={(troubleshoot) => `/troubleshoots/${troubleshoot.id}`}
      />
    </div>
  )
}

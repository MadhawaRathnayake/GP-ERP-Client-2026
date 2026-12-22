import { createColumnHelper } from "@tanstack/react-table"
import { CheckIcon, CircleAlertIcon, FileSpreadsheetIcon } from "lucide-react"
import { useMemo, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import { useMe } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { BranchFilter } from "@/components/BranchFilter"
import { DataGrid, type GridFeatures } from "@/components/DataGrid"
import { DocumentLink } from "@/components/DocumentLink"
import { PageLoader } from "@/components/PageLoader"
import { StatusPill } from "@/components/StatusPill"
import { QueryError } from "@/components/StatusView"
import { PdfButtons, TopBarButton } from "@/components/TopBarButton"
import { TopBarActions } from "@/components/TopBarActions"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ApiError } from "@/lib/http"
import { useBranchFilter } from "@/lib/listParams"
import { cn } from "@/lib/utils"
import { useBranches } from "@/pages/Admin/api"
import { ReportTotals } from "@/pages/Reports/ReportTotals"
import { AdvancedFiltersButton, glass, SharedAdvancedFilters } from "@/pages/Reports/ReportFilters"
import { reportFileName, useAdvancedFilters, useSharedFilterDetails } from "@/pages/Reports/reportFilterParams"
import { downloadQuotationReportExcel, useQuotationReport } from "./api"
import {
  quotationStatusLabels,
  quotationStatusPills,
  quotationStatusTones,
  type QuotationReportRow,
  type QuotationReportStatus,
} from "./types"

// More rows than this (about 50 pages) make the browser struggle to build the PDF.
const MAX_PDF_ROWS = 2_000
const columnHelper = createColumnHelper<GridFeatures, QuotationReportRow>()

function dayOf(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

export function QuotationReportPage() {
  const format = useFormat()
  const me = useMe().data
  const shared = useBranchFilter()
  const { data: branches } = useBranches()
  const [searchParams, setSearchParams] = useSearchParams()
  const [exporting, setExporting] = useState(false)
  const advanced = useAdvancedFilters()
  const sharedDetails = useSharedFilterDetails(advanced)
  const [advancedOpen, setAdvancedOpen] = useState(advanced.count > 0)
  // Unlike the lists, a report opens on all branches, so "My branch" is saved as its id.
  const branch =
    searchParams.get("branch") === null
      ? { ...shared, value: "all", branchId: undefined }
      : { ...shared, set: (next: string) => shared.set(next === "mine" && me ? String(me.branch.id) : next) }
  const now = new Date()
  const from = searchParams.get("from") || dayOf(new Date(now.getFullYear(), now.getMonth(), 1))
  const to = searchParams.get("to") || dayOf(now)
  const statusParam = searchParams.get("status")
  const status = statusParam && statusParam in quotationStatusLabels ? (statusParam as QuotationReportStatus) : undefined
  const { customer, salesManager, minAmount, maxAmount } = advanced.values
  const filters = useMemo(
    () => ({ from, to, branch: branch.branchId, status, customer, salesManager, minAmount, maxAmount }),
    [from, to, branch.branchId, status, customer, salesManager, minAmount, maxAmount],
  )
  // Changes wait for Apply, so quick changes send no requests.
  const [applied, setApplied] = useState(filters)
  const pending = JSON.stringify(applied) !== JSON.stringify(filters)
  const report = useQuotationReport(applied)
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("quotationNumber", {
          header: "Quotation No.",
          cell: (info) => (
            <DocumentLink permission="QUOTATIONS.VIEW" to={`/quotations/${info.row.original.id}`}>
              {info.getValue()}
            </DocumentLink>
          ),
        }),
        columnHelper.accessor("quotationDate", {
          header: "Date",
          cell: (info) => <span className="whitespace-nowrap">{format.date(info.getValue())}</span>,
        }),
        columnHelper.accessor("customerName", { header: "Customer" }),
        columnHelper.accessor("salesManagerName", { header: "Sales person" }),
        columnHelper.accessor("branchName", { header: "Branch" }),
        columnHelper.accessor((row) => quotationStatusLabels[row.status], {
          id: "status",
          header: "Status",
          cell: (info) => (
            <span className="whitespace-nowrap">
              <StatusPill tone={quotationStatusTones[info.row.original.status]}>{info.getValue()}</StatusPill>
            </span>
          ),
        }),
        columnHelper.accessor("validUntil", {
          header: "Valid until",
          cell: (info) => {
            const value = info.getValue()
            return <span className="whitespace-nowrap">{value ? format.date(value) : ""}</span>
          },
        }),
        columnHelper.accessor("grandTotal", {
          header: () => <div className="text-right">Total</div>,
          cell: (info) => <div className="text-right whitespace-nowrap tabular-nums">{format.money(info.getValue())}</div>,
        }),
      ]),
    [format],
  )

  const branchName =
    branch.value === "all" ? "All branches" : (branches?.find((one) => one.id === branch.branchId)?.name ?? "")

  const statusName = status ? quotationStatusLabels[status] : "All statuses"

  const details = [
    { label: "Period", value: `${format.date(from)} – ${format.date(to)}` },
    { label: "Branch", value: branchName },
    { label: "Status", value: statusName },
    ...sharedDetails,
  ]

  const totals = report.data
    ? [
        { label: "Quotations", value: report.data.totals.quotations.toLocaleString(), pill: "bg-chart-1" },
        { label: "Total value", value: format.money(report.data.totals.total), pill: "bg-status-confirmed" },
        ...report.data.statuses.map((group) => ({
          label: quotationStatusLabels[group.status],
          value: group.quotations.toLocaleString(),
          pill: quotationStatusPills[group.status],
        })),
      ]
    : []

  const fileName = (extension: string) =>
    reportFileName("Quotation report", [`${from} to ${to}`, branchName, statusName], advanced.count > 0, extension)

  const setFilter = (name: "from" | "to" | "status", value: string) =>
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

  const exportExcel = async () => {
    setExporting(true)
    try {
      await downloadQuotationReportExcel(applied, fileName("xlsx"))
    } catch (error) {
      toast.error(`Could not make the Excel file: ${error instanceof Error ? error.message : "unknown error"}`)
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <TopBarActions>
        <h1 className="mr-2 hidden text-2xl font-semibold tracking-tight sm:block">Quotation report</h1>
        {report.data && (
          <>
            <TopBarButton icon={FileSpreadsheetIcon} label="Export Excel" onClick={exportExcel} disabled={exporting || pending} />
            <PdfButtons
              disabledReason={
                pending
                  ? "Press Apply first: the PDF shows the report for the filters chosen."
                  : report.data.rows.length > MAX_PDF_ROWS
                  ? `The PDF holds up to ${MAX_PDF_ROWS.toLocaleString()} rows (about 50 pages); this report has ${report.data.rows.length.toLocaleString()}. Narrow the period or filters, or use Excel.`
                  : undefined
              }
              fileName={fileName("pdf")}
              document={() =>
                import("./QuotationReportDocument").then((module) => (
                  <module.QuotationReportDocument
                    report={report.data}
                    totals={totals}
                    details={[
                      ...details,
                      { label: "Quotations", value: report.data.rows.length.toLocaleString() },
                      { label: "Generated", value: format.dateTime(new Date().toISOString()) },
                    ]}
                    format={format}
                  />
                ))
              }
            />
          </>
        )}
      </TopBarActions>
      <div className="flex flex-wrap items-center gap-2">
        <label className={cn(glass, "flex h-10 items-center gap-2 px-3 text-sm")}>
          <span className="text-muted-foreground">From</span>
          <Input type="date" value={from} max={to} onChange={(event) => setFilter("from", event.target.value)} className="h-8 w-36 border-0 bg-transparent px-1 shadow-none" />
        </label>
        <label className={cn(glass, "flex h-10 items-center gap-2 px-3 text-sm")}>
          <span className="text-muted-foreground">To</span>
          <Input type="date" value={to} min={from} onChange={(event) => setFilter("to", event.target.value)} className="h-8 w-36 border-0 bg-transparent px-1 shadow-none" />
        </label>
        <BranchFilter filter={branch} className={cn(glass, "h-10 w-64")} />
        <Select value={status ?? "all"} onValueChange={(value) => setFilter("status", value === "all" ? "" : value)}>
          <SelectTrigger className={cn(glass, "h-10 w-72")} aria-label="Status">
            <span className="text-muted-foreground">Status:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {Object.entries(quotationStatusLabels).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="strong" className="h-10 px-4" disabled={!pending} onClick={() => setApplied(filters)}>
          <CheckIcon />
          Apply
        </Button>
        <AdvancedFiltersButton filters={advanced} open={advancedOpen} onOpenChange={setAdvancedOpen} />
      </div>
      {advancedOpen && (
        <div className="flex flex-wrap items-center gap-2 border-y border-border py-3">
          <SharedAdvancedFilters filters={advanced} from={from} to={to} payment={false} />
        </div>
      )}
      {report.error instanceof ApiError && report.error.status === 400 ? (
        <Card className="flex-row items-center gap-3 px-6 py-5 text-sm shadow-card">
          <CircleAlertIcon className="size-5 shrink-0 text-destructive" />
          {report.error.message}
        </Card>
      ) : report.error ? (
        <QueryError error={report.error} />
      ) : !report.data ? (
        <PageLoader />
      ) : (
        <>
          <ReportTotals totals={totals} />
          <DataGrid
            columns={columns}
            query={{ data: report.data.rows, isPending: false, error: null }}
            label="quotations"
            defaultPageSize={100}
            getRowId={(row) => String(row.id)}
          />
        </>
      )}
    </div>
  )
}

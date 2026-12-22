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
import { InvoiceStatusLabel } from "@/pages/MoneyDocuments/Invoices/InvoiceStatus"
import { paymentMethodLabels, statusLabels, type InvoiceStatus } from "@/pages/MoneyDocuments/Invoices/types"
import { downloadInvoiceReportExcel, useInvoiceReport } from "./api"
import { invoiceTypeLabels, type InvoiceReportRow, type InvoiceType } from "./types"

// More rows than this (about 50 pages) make the browser struggle to build the PDF.
const MAX_PDF_ROWS = 2_000
const columnHelper = createColumnHelper<GridFeatures, InvoiceReportRow>()

const invoicePages = {
  sales: { to: "/invoices", permission: "INVOICES.VIEW" },
  service: { to: "/repair-invoices", permission: "REPAIR_INVOICES.VIEW" },
  warranty: { to: "/warranty-invoices", permission: "WARRANTY_INVOICES.VIEW" },
} as const

function dayOf(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

export function InvoiceReportPage() {
  const format = useFormat()
  const me = useMe().data
  const shared = useBranchFilter()
  const { data: branches } = useBranches()
  const [searchParams, setSearchParams] = useSearchParams()
  const [exporting, setExporting] = useState(false)
  const advanced = useAdvancedFilters(["status"])
  // Left out of the URL = Finalized, the default view, so it doesn't count as an advanced filter.
  const statusParam = advanced.get("status")
  const status = statusParam === "all" || (statusParam && statusParam in statusLabels) ? (statusParam as InvoiceStatus | "all") : undefined
  const statusName = status === "all" ? "All statuses" : status ? statusLabels[status] : "Finalized"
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
  const typeParam = searchParams.get("type")
  const type = typeParam && typeParam in invoiceTypeLabels ? (typeParam as InvoiceType) : undefined
  const { customer, salesManager, paymentMethod, minAmount, maxAmount } = advanced.values
  const filters = useMemo(
    () => ({ from, to, branch: branch.branchId, type, customer, salesManager, paymentMethod, status, minAmount, maxAmount }),
    [from, to, branch.branchId, type, customer, salesManager, paymentMethod, status, minAmount, maxAmount],
  )
  // Changes wait for Apply, so quick changes send no requests.
  const [applied, setApplied] = useState(filters)
  const pending = JSON.stringify(applied) !== JSON.stringify(filters)
  const report = useInvoiceReport(applied)
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("invoiceNumber", {
          header: "Invoice No.",
          cell: (info) => (
            <DocumentLink
              permission={invoicePages[info.row.original.type].permission}
              to={`${invoicePages[info.row.original.type].to}/${info.row.original.id}`}
            >
              {info.getValue()}
            </DocumentLink>
          ),
        }),
        columnHelper.accessor((row) => invoiceTypeLabels[row.type], { id: "type", header: "Type" }),
        columnHelper.accessor("date", {
          header: "Date",
          cell: (info) => <span className="whitespace-nowrap">{format.date(info.getValue())}</span>,
        }),
        columnHelper.accessor((row) => statusLabels[row.status], {
          id: "status",
          header: "Status",
          cell: (info) => <span className="whitespace-nowrap"><InvoiceStatusLabel invoice={info.row.original} /></span>,
        }),
        columnHelper.accessor("customerName", { header: "Customer" }),
        columnHelper.accessor("salesManagerName", { header: "Sales person" }),
        columnHelper.accessor("branchName", { header: "Branch" }),
        columnHelper.accessor((row) => (row.paymentMethod ? paymentMethodLabels[row.paymentMethod] : ""), {
          id: "payment",
          header: "Payment",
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

  const details = [
    { label: "Period", value: `${format.date(from)} – ${format.date(to)}` },
    { label: "Branch", value: branchName },
    { label: "Type", value: type ? invoiceTypeLabels[type] : "All types" },
    { label: "Status", value: statusName },
    ...sharedDetails,
  ]

  const fileName = (extension: string) => reportFileName(
    "Invoice report",
    [`${from} to ${to}`, branchName, type ? invoiceTypeLabels[type] : "All types"],
    advanced.count > 0,
    extension,
  )

  const setFilter = (name: "from" | "to" | "type", value: string) =>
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
      await downloadInvoiceReportExcel(applied, fileName("xlsx"))
    } catch (error) {
      toast.error(`Could not make the Excel file: ${error instanceof Error ? error.message : "unknown error"}`)
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <TopBarActions>
        <h1 className="mr-2 hidden text-2xl font-semibold tracking-tight sm:block">Invoice report</h1>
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
                import("./InvoiceReportDocument").then((module) => (
                  <module.InvoiceReportDocument
                    report={report.data}
                    details={[
                      ...details,
                      { label: "Invoices", value: report.data.rows.length.toLocaleString() },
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
        <Select value={type ?? "all"} onValueChange={(value) => setFilter("type", value === "all" ? "" : value)}>
          <SelectTrigger className={cn(glass, "h-10 w-44")} aria-label="Type">
            <span className="text-muted-foreground">Type:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            {Object.entries(invoiceTypeLabels).map(([value, label]) => (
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
          <SharedAdvancedFilters filters={advanced} from={from} to={to} />
          <Select value={status ?? "finalized"} onValueChange={(value) => advanced.set({ status: value === "finalized" ? "" : value })}>
            <SelectTrigger className={cn(glass, "h-10 w-64")} aria-label="Status">
              <span className="text-muted-foreground">Status:</span>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {Object.entries(statusLabels).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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
          <ReportTotals
            totals={[
              { label: "Invoices", value: report.data.totals.invoices.toLocaleString(), pill: "bg-chart-1" },
              { label: "Discount", value: format.money(report.data.totals.discount), pill: "bg-chart-3" },
              { label: "VAT", value: format.money(report.data.totals.vat), pill: "bg-chart-5" },
              { label: "Total", value: format.money(report.data.totals.total), pill: "bg-status-confirmed" },
              ...(report.data.cancelled
                ? [{ label: `Cancelled since (${report.data.cancelled.invoices.toLocaleString()})`, value: format.money(report.data.cancelled.total), pill: "bg-destructive" }]
                : []),
            ]}
          />
          <DataGrid
            columns={columns}
            query={{ data: report.data.rows, isPending: false, error: null }}
            label="invoices"
            defaultPageSize={100}
            getRowId={(row) => String(row.id)}
          />
        </>
      )}
    </div>
  )
}

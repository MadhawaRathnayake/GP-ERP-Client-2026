import { createColumnHelper } from "@tanstack/react-table"
import { BanIcon, CircleAlertIcon, FileSpreadsheetIcon, PercentIcon, ReceiptTextIcon, WalletIcon } from "lucide-react"
import { useMemo, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import { useMe } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { BranchFilter } from "@/components/BranchFilter"
import { DataGrid, type GridFeatures } from "@/components/DataGrid"
import { StatTile } from "@/components/DetailCard"
import { DocumentLink } from "@/components/DocumentLink"
import { PageLoader } from "@/components/PageLoader"
import { QueryError } from "@/components/StatusView"
import { PdfButtons, TopBarButton } from "@/components/TopBarButton"
import { TopBarActions } from "@/components/TopBarActions"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ApiError } from "@/lib/http"
import { useBranchFilter } from "@/lib/listParams"
import { cn } from "@/lib/utils"
import { useBranches } from "@/pages/Admin/api"
import { paymentMethodLabels } from "@/pages/MoneyDocuments/Invoices/types"
import { downloadInvoiceReportExcel, useInvoiceReport } from "./api"
import { invoiceTypeLabels, type InvoiceReportRow, type InvoiceType } from "./types"

const columnHelper = createColumnHelper<GridFeatures, InvoiceReportRow>()
// The frosted look of the filter controls, as on the document lists.
const glass = "rounded-xl border border-foreground/10 bg-card/60 shadow-xs"

// Each kind of invoice opens on its own page, for users who may view that kind.
const invoicePages = {
  sales: { to: "/invoices", permission: "INVOICES.VIEW" },
  service: { to: "/repair-invoices", permission: "REPAIR_INVOICES.VIEW" },
  warranty: { to: "/warranty-invoices", permission: "WARRANTY_INVOICES.VIEW" },
} as const

// A day as YYYY-MM-DD in the browser's own calendar.
function dayOf(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

// The screen shows a few columns; its PDF is exactly this screen; the Excel (built on the server) holds every detail.
export function InvoiceReportPage() {
  const format = useFormat()
  const me = useMe().data
  const shared = useBranchFilter()
  const { data: branches } = useBranches()
  const [searchParams, setSearchParams] = useSearchParams()
  const [exporting, setExporting] = useState(false)
  // A report opens on all branches (lists open on the user's own): no ?branch means all, and "My branch" is saved as its id.
  const branch =
    searchParams.get("branch") === null
      ? { ...shared, value: "all", branchId: undefined }
      : { ...shared, set: (next: string) => shared.set(next === "mine" && me ? String(me.branch.id) : next) }
  const now = new Date()
  const from = searchParams.get("from") || dayOf(new Date(now.getFullYear(), now.getMonth(), 1))
  const to = searchParams.get("to") || dayOf(now)
  const typeParam = searchParams.get("type")
  const type = typeParam && typeParam in invoiceTypeLabels ? (typeParam as InvoiceType) : undefined
  const filters = useMemo(() => ({ from, to, branch: branch.branchId, type }), [from, to, branch.branchId, type])
  const report = useInvoiceReport(filters)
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
        columnHelper.accessor("finalizedAt", {
          header: "Date",
          cell: (info) => <span className="whitespace-nowrap">{format.date(info.getValue())}</span>,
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

  const period = `${format.date(from)} – ${format.date(to)} · ${branchName} · ${type ? invoiceTypeLabels[type] : "All types"}`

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
      await downloadInvoiceReportExcel(filters)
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
            <TopBarButton icon={FileSpreadsheetIcon} label="Export Excel" onClick={exportExcel} disabled={exporting} />
            <PdfButtons
              fileName={`invoice-report-${from}-${to}.pdf`}
              document={() =>
                import("./InvoiceReportDocument").then((module) => (
                  <module.InvoiceReportDocument report={report.data} period={period} format={format} />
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
        <BranchFilter filter={branch} className={cn(glass, "h-10 w-auto")} />
        <Select value={type ?? "all"} onValueChange={(value) => setFilter("type", value === "all" ? "" : value)}>
          <SelectTrigger className={cn(glass, "h-10 w-auto")} aria-label="Type">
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
      </div>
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
          <Card className="grid grid-cols-2 divide-x py-0 shadow-card lg:grid-cols-5">
            <StatTile icon={ReceiptTextIcon} tone="blue" label="Invoices" value={report.data.totals.invoices.toLocaleString()} />
            <StatTile icon={PercentIcon} tone="amber" label="Discount" value={format.money(report.data.totals.discount)} />
            <StatTile icon={PercentIcon} tone="violet" label="VAT" value={format.money(report.data.totals.vat)} />
            <StatTile icon={WalletIcon} tone="teal" label="Total" value={format.money(report.data.totals.total)} />
            <StatTile
              icon={BanIcon}
              tone="rose"
              label={`Cancelled since (${report.data.cancelled.invoices.toLocaleString()})`}
              value={format.money(report.data.cancelled.total)}
            />
          </Card>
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

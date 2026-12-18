import { createColumnHelper } from "@tanstack/react-table"
import { useMemo } from "react"
import { Link } from "react-router-dom"

import { useFormat } from "@/app/settings"
import { BranchFilter } from "@/components/BranchFilter"
import { DataGrid, type GridFeatures } from "@/components/DataGrid"
import { DocumentLink } from "@/components/DocumentLink"
import { SearchInput } from "@/components/SearchInput"
import { AdvancedSearchButton, ListWindowInfo } from "@/components/TopBarButton"
import { TopBarActions } from "@/components/TopBarActions"
import { useAdvancedSearch, useBranchFilter } from "@/lib/listParams"
import { InvoiceStatusLabel } from "@/pages/MoneyDocuments/Invoices/InvoicesPage"
import { invoiceNumberOf, statusLabels } from "@/pages/MoneyDocuments/Invoices/types"

import { useWarrantyInvoiceCount, useWarrantyInvoiceSearch, useWarrantyInvoices } from "./api"
import type { WarrantyInvoiceSummary } from "./types"

const columnHelper = createColumnHelper<GridFeatures, WarrantyInvoiceSummary>()

// No Create button: a warranty invoice is made from its troubleshoot, once the replacement is confirmed.
export function WarrantyInvoicesPage() {
  const format = useFormat()
  const invoices = useWarrantyInvoices()
  const count = useWarrantyInvoiceCount()
  const advanced = useAdvancedSearch()
  const branch = useBranchFilter()
  const found = useWarrantyInvoiceSearch(advanced.query, { limit: advanced.limit })

  // The faulty unit's model and serial are a searchable column, so a serial typed in the box finds its claim's invoice.
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor((invoice) => invoiceNumberOf(invoice), {
          id: "number",
          header: "Invoice No.",
          cell: (info) => (
            <Link to={`/warranty-invoices/${info.row.original.id}`} className="font-medium hover:underline">
              {info.getValue()}
            </Link>
          ),
        }),
        columnHelper.accessor("createdAt", { header: "Created", cell: (info) => format.date(info.getValue()) }),
        columnHelper.accessor((invoice) => invoice.warrantyClaim.troubleshootNumber, {
          id: "claim",
          header: "Troubleshoot No.",
          cell: (info) => (
            <DocumentLink permission="TROUBLESHOOTS.VIEW" to={`/troubleshoots/${info.row.original.warrantyClaimId}`}>
              {info.getValue()}
            </DocumentLink>
          ),
        }),
        columnHelper.accessor((invoice) => `${invoice.customer.code} ${invoice.customer.name}`, {
          id: "customer",
          header: "Customer",
          cell: (info) => <div className="max-w-64 whitespace-normal">{info.row.original.customer.name}</div>,
        }),
        columnHelper.accessor((invoice) => [invoice.warrantyClaim.model, invoice.warrantyClaim.serialNumber].filter(Boolean).join(" "), {
          id: "faulty",
          header: "Faulty unit",
          cell: (info) => (
            <div className="max-w-72 whitespace-normal">
              {info.row.original.warrantyClaim.model}
              {info.row.original.warrantyClaim.serialNumber && (
                <span className="block font-mono text-xs text-muted-foreground">{info.row.original.warrantyClaim.serialNumber}</span>
              )}
            </div>
          ),
        }),
        columnHelper.accessor("grandTotal", {
          header: "Total",
          cell: (info) => <span className="tabular-nums">{format.money(info.getValue())}</span>,
        }),
        columnHelper.accessor((invoice) => statusLabels[invoice.status], {
          id: "status",
          header: "Status",
          cell: (info) => <InvoiceStatusLabel invoice={info.row.original} />,
        }),
      ]),
    [format],
  )

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <TopBarActions>
        <SearchInput placeholder="Search invoice no., troubleshoot no., customer, model, serial…" />
        <AdvancedSearchButton search={advanced} />
        <BranchFilter filter={branch} />
        <ListWindowInfo loaded={invoices.data?.length} total={count.data} label="warranty invoices" />
      </TopBarActions>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Warranty invoices</h1>
        <p className="text-sm text-muted-foreground">Replacement units issued for confirmed warranty claims, and any fee.</p>
      </div>

      <DataGrid
        columns={columns}
        query={invoices}
        found={found}
        rowFilter={branch.matches}
        label="warranty invoices"
        getRowId={(invoice) => String(invoice.id)}
        rowHref={(invoice) => `/warranty-invoices/${invoice.id}`}
      />
    </div>
  )
}

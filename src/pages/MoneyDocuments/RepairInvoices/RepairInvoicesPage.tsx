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

import { useRepairInvoiceCount, useRepairInvoiceSearch, useRepairInvoices } from "./api"
import type { RepairInvoiceSummary } from "./types"

const columnHelper = createColumnHelper<GridFeatures, RepairInvoiceSummary>()

// No Create button: a repair invoice is made from its completed repair.
export function RepairInvoicesPage() {
  const format = useFormat()
  const invoices = useRepairInvoices()
  const count = useRepairInvoiceCount()
  const advanced = useAdvancedSearch()
  const branch = useBranchFilter()
  const found = useRepairInvoiceSearch(advanced.query, { limit: advanced.limit })

  // The items' models and serials are searchable columns, so a serial typed in the box finds its invoice.
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor((invoice) => invoiceNumberOf(invoice), {
          id: "number",
          header: "Invoice No.",
          cell: (info) => (
            <Link to={`/repair-invoices/${info.row.original.id}`} className="font-medium hover:underline">
              {info.getValue()}
            </Link>
          ),
        }),
        columnHelper.accessor("createdAt", { header: "Created", cell: (info) => format.date(info.getValue()) }),
        columnHelper.accessor((invoice) => invoice.repair.repairNumber, {
          id: "repair",
          header: "Repair No.",
          cell: (info) => (
            <DocumentLink permission="REPAIRS.VIEW" to={`/repairs/${info.row.original.repairId}`}>
              {info.getValue()}
            </DocumentLink>
          ),
        }),
        columnHelper.accessor((invoice) => `${invoice.customer.code} ${invoice.customer.name}`, {
          id: "customer",
          header: "Customer",
          cell: (info) => <div className="max-w-64 whitespace-normal">{info.row.original.customer.name}</div>,
        }),
        columnHelper.accessor(
          (invoice) => invoice.repair.repairReceivedNote.items.map((item) => [item.model, item.serialNumber].filter(Boolean).join(" ")).join(", "),
          {
            id: "items",
            header: "Items",
            cell: (info) => (
              <ul className="max-w-80 space-y-0.5 whitespace-normal">
                {info.row.original.repair.repairReceivedNote.items.map((item, index) => (
                  <li key={index}>
                    {item.model}
                    {item.serialNumber && <span className="ml-1 font-mono text-xs text-muted-foreground">{item.serialNumber}</span>}
                  </li>
                ))}
              </ul>
            ),
          },
        ),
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
        <SearchInput placeholder="Search invoice no., repair no., customer, model, serial…" />
        <AdvancedSearchButton search={advanced} />
        <BranchFilter filter={branch} />
        <ListWindowInfo loaded={invoices.data?.length} total={count.data} label="repair invoices" />
      </TopBarActions>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Repair invoices</h1>
        <p className="text-sm text-muted-foreground">What customers pay for a completed repair: its parts and service charge.</p>
      </div>

      <DataGrid
        columns={columns}
        query={invoices}
        found={found}
        rowFilter={branch.matches}
        label="repair invoices"
        getRowId={(invoice) => String(invoice.id)}
        rowHref={(invoice) => `/repair-invoices/${invoice.id}`}
      />
    </div>
  )
}

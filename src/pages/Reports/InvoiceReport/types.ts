import type { InvoiceStatus, PaymentMethod } from "@/pages/MoneyDocuments/Invoices/types"

export type InvoiceType = "sales" | "service" | "warranty"

export const invoiceTypeLabels: Record<InvoiceType, string> = { sales: "Sales", service: "Service", warranty: "Warranty" }

export interface InvoiceReportFilters {
  from: string
  to: string
  branch?: number
  type?: InvoiceType
  customer?: string
  salesManager?: string
  paymentMethod?: PaymentMethod
  status?: InvoiceStatus | "all"
  minAmount?: string
  maxAmount?: string
}

export interface InvoiceReportRow {
  id: number
  invoiceNumber: string
  type: InvoiceType
  status: InvoiceStatus
  // The date the report goes by: finalized date, or created date for an invoice never finalized.
  date: string
  customerName: string
  salesManagerName: string
  branchId: number
  branchName: string
  paymentMethod: PaymentMethod | null
  grandTotal: number
}

export interface InvoiceReport {
  rows: InvoiceReportRow[]
  totals: { invoices: number; subtotal: number; discount: number; vat: number; total: number }
  // Finalized in the period and cancelled since: not in rows or totals. Only for the default Finalized view, else null.
  cancelled: { invoices: number; total: number } | null
}

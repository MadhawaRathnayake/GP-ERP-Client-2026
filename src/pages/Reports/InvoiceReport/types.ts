import type { PaymentMethod } from "@/pages/MoneyDocuments/Invoices/types"

// GET /invoice-report: the server's invoice-report.schema.ts. Amounts are the server's, never recalculated here.

export type InvoiceType = "sales" | "service" | "warranty"

export const invoiceTypeLabels: Record<InvoiceType, string> = { sales: "Sales", service: "Service", warranty: "Warranty" }

export interface InvoiceReportFilters {
  from: string
  to: string
  branch?: number
  type?: InvoiceType
}

export interface InvoiceReportRow {
  id: number
  invoiceNumber: string
  type: InvoiceType
  finalizedAt: string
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
  // Finalized in the period and cancelled since: not in rows or totals.
  cancelled: { invoices: number; total: number }
}

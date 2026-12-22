import type { PaymentMethod } from "@/pages/MoneyDocuments/Invoices/types"

export type InvoiceType = "sales" | "service" | "warranty"

export const invoiceTypeLabels: Record<InvoiceType, string> = { sales: "Sales", service: "Service", warranty: "Warranty" }

export interface ItemReportFilters {
  from: string
  to: string
  branch?: number
  type?: InvoiceType
  customer?: string
  salesManager?: string
  paymentMethod?: PaymentMethod
  product?: string
  category?: string
  minAmount?: string
  maxAmount?: string
}

// One invoice line. Cost is only in the Excel.
export interface ItemReportRow {
  id: number
  invoiceId: number
  invoiceNumber: string
  type: InvoiceType
  finalizedAt: string
  customerName: string
  sku: string
  productName: string
  quantity: number
  unitPrice: number
  lineTotal: number
}

export interface ItemReport {
  rows: ItemReportRow[]
  totals: { lines: number; quantity: number; subtotal: number; discount: number; vat: number; total: number }
}

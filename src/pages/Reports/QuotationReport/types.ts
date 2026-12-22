import type { PillTone } from "@/components/StatusPill"

export const quotationStatusLabels = {
  active: "Active",
  creditConfirmed: "Credit confirmed",
  paymentConfirmed: "Payment confirmed",
  invoiceCreated: "Invoice created",
  cancelled: "Cancelled",
  cancelledAfterCredit: "Cancelled after credit",
  cancelledAfterPayment: "Cancelled after payment",
  autoCancelled: "Automatically cancelled",
} as const

export type QuotationReportStatus = keyof typeof quotationStatusLabels

export const quotationStatusTones: Record<QuotationReportStatus, PillTone> = {
  active: "info",
  creditConfirmed: "good",
  paymentConfirmed: "good",
  invoiceCreated: "good",
  cancelled: "bad",
  cancelledAfterCredit: "bad",
  cancelledAfterPayment: "bad",
  autoCancelled: "warn",
}

export const quotationStatusPills: Record<QuotationReportStatus, string> = {
  active: "bg-status-open",
  creditConfirmed: "bg-status-confirmed",
  paymentConfirmed: "bg-status-confirmed",
  invoiceCreated: "bg-status-done",
  cancelled: "bg-destructive",
  cancelledAfterCredit: "bg-destructive",
  cancelledAfterPayment: "bg-destructive",
  autoCancelled: "bg-chart-3",
}

export interface QuotationReportFilters {
  from: string
  to: string
  branch?: number
  status?: QuotationReportStatus
  customer?: string
  salesManager?: string
  minAmount?: string
  maxAmount?: string
}

export interface QuotationReportRow {
  id: number
  quotationNumber: string
  quotationDate: string
  validUntil: string | null
  status: QuotationReportStatus
  customerName: string
  salesManagerName: string
  branchId: number
  branchName: string
  grandTotal: number
}

export interface QuotationReport {
  rows: QuotationReportRow[]
  totals: { quotations: number; subtotal: number; discount: number; vat: number; total: number }
  statuses: { status: QuotationReportStatus; quotations: number }[]
}

import type { LifecycleStepState } from "@/components/LifecycleBar"
import type { DeliveryNoteStatus } from "@/pages/DeliveryNotes/types"
import { isCancelled as isInvoiceCancelled, type InvoiceStatus, type InvoiceType, type PaymentMethod } from "@/pages/MoneyDocuments/Invoices/types"
import type { QuotationStatus } from "@/pages/MoneyDocuments/Quotations/types"

// A sales order: one sale from its quotation (or a direct invoice) to its delivery note, read from
// GET /sales-orders. The server works out the stage and the steps; the wording is here.
export type SalesStage =
  | "quotationCreated"
  | "paymentConfirmed"
  | "creditConfirmed"
  | "quotationCancelled"
  | "quotationExpired"
  | "cancelledAfterPayment"
  | "cancelledAfterCredit"
  | "invoiceCancelled"
  | "invoiceNotLinked"
  | "invoiceDraft"
  | "cancelledAtDraft"
  | "invoicePrepared"
  | "cancelledAtPrepared"
  | "invoiced"
  | "cancelledAfterInvoiced"
  | "deliveryNoteCancelled"
  | "deliveryVerified"
  | "deliveryIssued"
  | "delivered"

export const stageLabels: Record<SalesStage, string> = {
  quotationCreated: "Quotation created",
  paymentConfirmed: "Payment confirmed in quotation",
  creditConfirmed: "Credit confirmed in quotation",
  quotationCancelled: "Quotation cancelled",
  quotationExpired: "Quotation expired",
  cancelledAfterPayment: "Cancelled after payment confirmed",
  cancelledAfterCredit: "Cancelled after credit confirmed",
  invoiceCancelled: "Invoice cancelled, awaiting a new one",
  invoiceNotLinked: "Invoiced in the old system",
  invoiceDraft: "Draft invoice",
  cancelledAtDraft: "Cancelled at draft invoice",
  invoicePrepared: "Invoice prepared",
  cancelledAtPrepared: "Cancelled at prepared invoice",
  invoiced: "Invoiced",
  cancelledAfterInvoiced: "Cancelled after invoiced",
  deliveryNoteCancelled: "Delivery note cancelled, awaiting a new one",
  deliveryVerified: "Verified for delivery",
  deliveryIssued: "Delivery issued",
  delivered: "Delivered",
}

export type SalesStepKey =
  | "quotation"
  | "confirmed"
  | "invoiceDraft"
  | "invoicePrepared"
  | "invoiced"
  | "verified"
  | "issued"
  | "delivered"

export const stepLabels: Record<SalesStepKey, string> = {
  quotation: "Quotation",
  confirmed: "Confirmed",
  invoiceDraft: "Draft invoice",
  invoicePrepared: "Prepared",
  invoiced: "Invoiced",
  verified: "Verified",
  issued: "Issued",
  delivered: "Delivered",
}

export interface SalesStep {
  key: SalesStepKey
  state: LifecycleStepState
  at: string | null
  by: string | null
}

// The steps as <LifecycleBar /> draws them.
export const withStepLabels = (steps: SalesStep[]) => steps.map((step) => ({ ...step, label: stepLabels[step.key] }))

// Every step an order can go through, in order: the overview table's step columns.
export const stepSlots = Object.entries(stepLabels).map(([key, label]) => ({ key, label }))

// The word beside an invoice's number: it isn't numbered yet, or it is cancelled.
export function invoiceNote(status: InvoiceStatus) {
  if (isInvoiceCancelled(status)) return "cancelled"
  if (status === "draft" || status === "prepared") return status
  return undefined
}

export type SalesOrderSort = "order" | "quotation" | "invoice" | "deliveryNote"
export type SalesOrderShow = "all" | "invoiced" | "delivery"

export const sortLabels: Record<SalesOrderSort, string> = {
  order: "Newest order",
  quotation: "Quotation date",
  invoice: "Invoice date",
  deliveryNote: "Delivery note date",
}

export const showLabels: Record<SalesOrderShow, string> = {
  all: "All orders",
  invoiced: "Invoiced",
  delivery: "With delivery note",
}

export interface SalesOrderQuery {
  q: string
  sort: SalesOrderSort
  show: SalesOrderShow
  page: number
  limit: number
  // Only the orders of this branch (their first document's: the quotation, or a direct invoice); undefined = every branch.
  branch: number | undefined
}

interface Person {
  id: string
  name: string
}

export interface SalesOrderSummary {
  id: number
  orderNumber: string
  createdAt: string
  // Its first document's branch: the quotation's, or the direct invoice's.
  branchId: number
  type: InvoiceType
  customer: Person & { code: string }
  quotation: { id: number; quotationNumber: string; quotationDate: string; status: QuotationStatus; grandTotal: number } | null
  // The current invoice: the one that isn't cancelled, else the latest cancelled one.
  invoice: {
    id: number
    // The invoice number, or the draft number while it is a draft.
    number: string
    status: InvoiceStatus
    createdAt: string
    finalizedAt: string | null
    grandTotal: number
    paymentMethod: PaymentMethod | null
  } | null
  deliveryNote: { id: number; deliveryNoteNumber: string; status: DeliveryNoteStatus; issuedAt: string | null } | null
  // The live invoice's total, else the quotation's.
  amount: { value: number; source: "invoice" | "quotation" }
  stage: SalesStage
  steps: SalesStep[]
}

export interface SalesOrderPage {
  data: SalesOrderSummary[]
  total: number
}

export interface SalesOrderInvoice extends NonNullable<SalesOrderSummary["invoice"]> {
  draftNumber: string
  invoiceNumber: string | null
  isImported: boolean
  dueDate: string
  paymentDetails: string | null
  creator: Person | null
  finalizer: Person | null
  cancelledAt: string | null
  canceller: Person | null
}

export interface SalesOrderLine {
  lineNo: number
  productId: string
  sku: string
  description: string
  quantity: number
  unitPrice: number
  discountAmount: number
  taxAmount: number
  lineTotal: number
}

export interface SalesOrder extends Omit<SalesOrderSummary, "quotation" | "deliveryNote"> {
  salesManager: Person
  deliveryLocation: string | null
  quotation:
    | (NonNullable<SalesOrderSummary["quotation"]> & {
        validUntil: string | null
        creator: Person | null
        confirmedBy: Person | null
      })
    | null
  // Newest first; the cancelled ones are the order's history.
  invoices: SalesOrderInvoice[]
  deliveryNote:
    | (NonNullable<SalesOrderSummary["deliveryNote"]> & {
        createdAt: string
        itemVerifier: string | null
        itemIssuer: string | null
        deliveredAt: string | null
        deliveredBy: string | null
      })
    | null
  // The current invoice's lines, else the quotation's.
  lines: SalesOrderLine[]
  linesFrom: "invoice" | "quotation"
  totals: {
    serviceCharge: number | null
    subtotal: number
    discountTotal: number
    taxTotal: number
    grandTotal: number
  }
}

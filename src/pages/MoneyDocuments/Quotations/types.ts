import type { VatMethod } from "@/pages/MoneyDocuments/documentAmounts"

// Mirrors QuotationStatus in GP-ERP-Server/prisma/schema.prisma. Every saved quotation is active; users move it to
// cancelled, creditConfirmed or paymentConfirmed and back. Cancelling a confirmed one makes the server store
// cancelledAfterCredit / cancelledAfterPayment. invoiceCreated is set by invoicing; once its invoice is cancelled it can
// only be cancelled (cancelledAfterFinalized, which never reopens). expired is set by the server on an active quotation
// nobody has dated or changed in 3 days; it is only a mark, and the quotation is edited and confirmed as if active.
// The rest are reserved by the server and not used yet.
export type QuotationStatus =
  | "draft"
  | "pending"
  | "approved"
  | "rejected"
  | "active"
  | "accepted"
  | "declined"
  | "expired"
  | "cancelled"
  | "cancelledAfterCredit"
  | "cancelledAfterPayment"
  | "creditConfirmed"
  | "paymentConfirmed"
  | "invoiceCreated"
  | "cancelledAfterFinalized"
// The statuses a user can set.
export type SettableStatus = Extract<QuotationStatus, "active" | "cancelled" | "creditConfirmed" | "paymentConfirmed">

export const isCancelled = (status: QuotationStatus) =>
  status === "cancelled" ||
  status === "cancelledAfterCredit" ||
  status === "cancelledAfterPayment" ||
  status === "cancelledAfterFinalized"

export const isConfirmedCancel = (status: QuotationStatus) =>
  status === "cancelledAfterCredit" || status === "cancelledAfterPayment"

// percentage = % of the line subtotal; fixed = an amount off the whole line, not per unit.
export type DiscountType = "none" | "percentage" | "fixed"

// A user the sales manager dropdown offers (chosen in Admin → Dropdowns).
export interface SalesManager {
  id: string
  name: string
}

export interface QuotationItem {
  id: number
  lineNo: number
  productId: string
  // description is the product's own (null when it has none); imageUrl is shown on the printed quotation.
  product: { sku: string; description: string | null; imageUrl: string | null }
  // The product title when the line was saved, unless one was typed.
  description: string
  quantity: number
  unitPrice: number
  // The product price when the line was saved; unitPrice differs when a special price was given. Null on lines saved
  // before it was kept, whose special price can't be told apart.
  listPrice: number | null
  // The product cost when the line was saved.
  unitCost: number
  discountType: DiscountType
  discountValue: number
  // VAT percent from the settings when the line was saved.
  taxRate: number
  // Calculated by the server: subtotal = quantity × unitPrice; the discount comes off it, then VAT is added.
  subtotal: number
  discountAmount: number
  taxAmount: number
  lineTotal: number
}

// A row of the quotations list: no lines.
export interface QuotationSummary {
  id: number
  // "QT26DEC01000001" (made before: "GPQ-0000001"): set by the server, shown wherever the quotation is named. Use this, never the id.
  quotationNumber: string
  customerId: string
  customer: { id: string; code: string; name: string }
  salesManagerId: string
  salesManager: SalesManager
  // "2026-11-04"
  quotationDate: string
  validUntil: string | null
  deliveryLocation: string | null
  isPreOrdered: boolean
  status: QuotationStatus
  // Why it was last cancelled, by whom and when (the server's reason when expired); kept when it is reopened.
  cancelReason: string | null
  cancelledBy: string | null
  cancelledAt: string | null
  // The sums of the lines, calculated by the server.
  subtotal: number
  discountTotal: number
  taxTotal: number
  grandTotal: number
  // How its lines' VAT rates were chosen, and how its amounts were worked out (GP-ERP-Server
  // docs/decisions/document-amounts.md: version 1 rounded each line's VAT on its own).
  vatMethod: VatMethod
  calculationVersion: number
  // notes are internal; terms are for the customer.
  notes: string | null
  terms: string | null
  // The branch of the user who made it (useBranchName in pages/Admin/api.ts).
  branchId: number
  createdBy: string | null
  createdAt: string
  modifiedBy: string | null
  modifiedAt: string | null
  // true = deleted; it can be restored.
  isDeleted: boolean
}

// The customer as the printed quotation shows it ("Bill To").
export interface DocumentCustomer {
  id: string
  code: string
  name: string
  email: string | null
  phones: string[]
  houseNumber: string | null
  street: string | null
  city: string | null
  district: string | null
  country: string
  contactPerson: string | null
  contactPhones: string[]
  vatNumber: string | null
}

export interface Quotation extends Omit<QuotationSummary, "customer"> {
  customer: DocumentCustomer
  items: QuotationItem[]
}

// What the form sends for a line. Leave unitPrice out to use the product's price; the server works out the rest.
export type QuotationItemInput = Pick<QuotationItem, "productId" | "description" | "quantity" | "discountType" | "discountValue"> & {
  unitPrice?: number
}

export interface NewQuotation {
  customerId: string
  salesManagerId: string
  quotationDate: string
  validUntil: string | null
  notes: string | null
  terms: string | null
  deliveryLocation: string | null
  isPreOrdered: boolean
  // At least one.
  items: QuotationItemInput[]
  // Not saved: the grand total the form showed. The server saves only if its own is the same, to the cent; otherwise
  // it answers 409 TOTALS_CHANGED with its figures (lines.ts serverFiguresOf).
  expectedGrandTotal?: number
}

// `items` replaces every line. Only an active quotation can change anything but its status and isDeleted.
// cancelReason is required when cancelling, and refused otherwise.
export type QuotationUpdate = Partial<NewQuotation & { status: SettableStatus; isDeleted: boolean; cancelReason: string }> & { id: number }

// A saved line was given a special price when its price differs from the product's price kept beside it.
export function hasSpecialPrice(item: Pick<QuotationItem, "unitPrice" | "listPrice">) {
  // undefined, not only null: a response the server cached before list prices were kept doesn't have the field.
  return item.listPrice !== null && item.listPrice !== undefined && item.unitPrice !== item.listPrice
}

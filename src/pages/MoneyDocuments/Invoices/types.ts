import type { TrackingType } from "@/pages/Products/types"
import type { VatMethod } from "@/pages/MoneyDocuments/documentAmounts"
import type { DiscountType, QuotationItemInput, QuotationStatus, SalesManager } from "@/pages/MoneyDocuments/Quotations/types"
import type { DeliveryNoteStatus } from "@/pages/DeliveryNotes/types"
import type { Approval } from "@/pages/InternalRequisitions/types"

// Mirrors InvoiceStatus in GP-ERP-Server/prisma/schema.prisma. A draft can be edited; a sale becomes prepared once its
// units are scanned and its item preparer added (back to draft when its goods change); finalizing gives it its invoice
// number and commits its products (issuing the delivery note takes them out of the warehouse). Draft and prepared ones
// cancel at once (cancelled, cancelledAfterPrepared); a finalized one only once its delivery note is cancelled, through
// the cancel request when approval is on (cancelledAfterFinalized). Only a repair invoice is paymentConfirmed or
// creditConfirmed, between draft and finalized.
export type InvoiceStatus =
  | "draft"
  | "prepared"
  | "paymentConfirmed"
  | "creditConfirmed"
  | "finalized"
  | "cancelled"
  | "cancelledAfterPrepared"
  | "cancelledAfterFinalized"

export const statusLabels: Record<InvoiceStatus, string> = {
  draft: "Draft",
  prepared: "Prepared",
  paymentConfirmed: "Payment confirmed",
  creditConfirmed: "Credit confirmed",
  finalized: "Finalized",
  cancelled: "Cancelled",
  cancelledAfterPrepared: "Cancelled after prepared",
  cancelledAfterFinalized: "Cancelled after finalized",
}

export const isCancelled = (status: InvoiceStatus) =>
  status === "cancelled" || status === "cancelledAfterPrepared" || status === "cancelledAfterFinalized"

// A request to cancel it waits for a decision: nothing else can be done to it meanwhile.
export const hasCancelRequest = (invoice: Pick<InvoiceSummary, "status" | "cancelRequestedAt">) =>
  invoice.cancelRequestedAt !== null && !isCancelled(invoice.status)

// Mirrors SalesDocumentType in GP-ERP-Server/prisma/schema.prisma. The invoices made here (pages/Invoices) are sales;
// service is a repair's invoice (pages/RepairInvoices), warranty a warranty claim's (pages/WarrantyInvoices), or either
// one imported from the old system, which /invoices shows read only.
export type InvoiceType = "sales" | "service" | "warranty"

export const typeLabels: Record<InvoiceType, string> = { sales: "Sales", service: "Service", warranty: "Warranty" }

// What a service or warranty invoice is about. oldInvoiceId and oldSerialItemId are links to the invoice the item was
// sold on and the unit, shown by their numbers; repairReceiveNoteId and troubleshootId are old-system numbers (text).
export type TypeField = "repairReceiveNoteId" | "troubleshootId" | "oldInvoiceId" | "oldSerialItemId" | "productModel"

export const typeFieldLabels: Record<TypeField, string> = {
  repairReceiveNoteId: "Repair received note",
  troubleshootId: "Troubleshoot",
  oldInvoiceId: "Old invoice",
  oldSerialItemId: "Old serial number",
  productModel: "Product model",
}

// The fields each type has. Same as the server's CHECK "Invoice_type_fields_check".
export const fieldsOfType: Record<InvoiceType, TypeField[]> = {
  sales: [],
  service: ["repairReceiveNoteId", "oldInvoiceId", "oldSerialItemId"],
  warranty: ["troubleshootId", "oldInvoiceId", "oldSerialItemId", "productModel"],
}

// What a type field shows: the links show their number.
export function typeFieldText(
  invoice: Pick<InvoiceSummary, "repairReceiveNoteId" | "troubleshootId" | "productModel" | "oldInvoiceNumber" | "oldSerialNumber">,
  field: TypeField,
): string | null {
  if (field === "oldInvoiceId") return invoice.oldInvoiceNumber
  if (field === "oldSerialItemId") return invoice.oldSerialNumber
  return invoice[field]
}

// Required on sales and repair invoices, optional on warranty ones. The labels are the old system's.
export type PaymentMethod = "cash" | "credit" | "cheque" | "bankTransfer"

export const paymentMethodLabels: Record<PaymentMethod, string> = {
  cash: "Cash",
  credit: "Credit",
  cheque: "Cheque",
  bankTransfer: "Bank Transfer",
}

// paymentDetails is asked for, and saved, only with these methods.
export const paymentDetailsLabels: Partial<Record<PaymentMethod, string>> = {
  cheque: "Cheque number - bank name",
  bankTransfer: "Bank name",
}

export interface InvoiceItem {
  id: number
  lineNo: number
  productId: string
  product: { sku: string; title: string; description: string | null; imageUrl: string | null; warrantyMonths: number }
  // The product's tracking type when the line was made: a draft keeps it if the product's changes later. A serial line
  // needs a scanned unit for each before finalizing; a quantity line may have some.
  trackingType: TrackingType
  description: string
  quantity: number
  unitPrice: number
  // The product cost when the line was saved, which may differ from the quotation's.
  unitCost: number
  discountType: DiscountType
  discountValue: number
  taxRate: number
  subtotal: number
  discountAmount: number
  taxAmount: number
  lineTotal: number
  // The product's warranty when the line was saved, and when it ends ("YYYY-MM-DD", set on finalize; null before, or
  // without warranty). Warranty starts on the invoice.
  warrantyMonths: number
  warrantyEndsAt: string | null
  // A warranty claim's line only (pages/WarrantyInvoices): the warranty its replacement unit gets, and why for other and
  // none. Null on every other invoice.
  warrantyChoice: WarrantyChoice | null
  warrantyReason: string | null
}

// The rest of the faulty unit's warranty, a new full one (the product's), another period, or none (D24).
export type WarrantyChoice = "rest" | "full" | "other" | "none"

// A unit the warehouse scanned for a line: picked on the draft, sold once finalized.
export interface InvoiceSerialPick {
  productId: string
  serialItem: {
    id: number
    serialNumber: string
    palletNumber: string | null
    // Where the unit was scanned (all of an invoice's units in one warehouse); null once its delivery note is issued.
    warehouseId: number | null
    accessories: { serialNumber: string; accessory: { name: string } }[]
  }
}

// One scan on a draft: a known unit's serial, an accessory serial or a pallet number. With newSerialProductId, `code` is
// registered as a new unit of that product (it wasn't in the system).
export interface InvoiceScanRequest {
  id: number
  code: string
  warehouseId: number
  newSerialProductId?: string
}

export interface InvoiceScanResult {
  added: { serialItemId: number; serialNumber: string; sku: string }[]
  // Units of a scanned pallet that couldn't be added.
  skipped: number
  isNew: boolean
}

// Each product on the invoice with the units scanned for it. A serial-tracked product (`required`) needs one per unit
// before finalizing; a quantity-tracked one may have some. A product on two lines shares its units, so it is listed once.
export interface SerialProgress {
  productId: string
  sku: string
  description: string
  quantity: number
  required: boolean
  picks: InvoiceSerialPick[]
}

export function serialProgress(invoice: Pick<Invoice, "items" | "serialPicks">): SerialProgress[] {
  const products: SerialProgress[] = []
  for (const item of invoice.items) {
    const listed = products.find((product) => product.productId === item.productId)
    if (listed) {
      listed.quantity += item.quantity
      listed.required ||= item.trackingType === "serial"
      continue
    }
    products.push({
      productId: item.productId,
      sku: item.product.sku,
      description: item.description,
      quantity: item.quantity,
      required: item.trackingType === "serial",
      picks: invoice.serialPicks.filter((pick) => pick.productId === item.productId),
    })
  }
  return products
}

// The units still to scan before the invoice can be finalized (serial-tracked products only).
export function serialsStillNeeded(progress: SerialProgress[]) {
  return progress.filter((product) => product.required).reduce((total, product) => total + product.quantity - product.picks.length, 0)
}

export interface InvoiceSummary {
  id: number
  // "IN26DEC01000003-draft", given on create (invoices made before: "26NOV_GP01_3-draft").
  draftNumber: string
  // "IN26DEC01000014", given on finalize (before: "26NOV_GP01_14"). Show invoiceNumberOf(invoice).
  invoiceNumber: string | null
  status: InvoiceStatus
  // null when made without a quotation.
  quotationId: number | null
  quotation: { id: number; quotationNumber: string } | null
  customerId: string
  customer: { id: string; code: string; name: string }
  salesManagerId: string
  salesManager: SalesManager
  // Sales, unless imported from the old system (see InvoiceType). The type's fields (fieldsOfType) are null on a sale.
  type: InvoiceType
  repairReceiveNoteId: string | null
  troubleshootId: string | null
  // Links to the invoice the item was sold on and the unit itself, with their numbers; an imported invoice may have
  // only the number (old-system text, no link).
  oldInvoiceId: number | null
  oldInvoiceNumber: string | null
  oldSerialItemId: number | null
  oldSerialNumber: string | null
  productModel: string | null
  deliveryLocation: string | null
  paymentMethod: PaymentMethod | null
  paymentDetails: string | null
  // "2026-11-04"
  dueDate: string
  // An imported old service or warranty invoice's charge, with its VAT rate; null on a sale.
  serviceCharge: number | null
  serviceTaxRate: number | null
  subtotal: number
  discountTotal: number
  taxTotal: number
  grandTotal: number
  // How its lines' VAT rates were chosen, and how its amounts were worked out (as on a quotation).
  vatMethod: VatMethod
  calculationVersion: number
  // Internal, not printed.
  notes: string | null
  finalizedBy: string | null
  finalizedAt: string | null
  cancelledBy: string | null
  cancelledAt: string | null
  // Why it was cancelled, or why a waiting request asks to.
  cancelReason: string | null
  // A request to cancel waits for a decision while these are set and it isn't cancelled (Admin → Approvals); kept once
  // approved.
  cancelRequestedBy: string | null
  cancelRequestedAt: string | null
  // Who prepared the goods: a sales invoice needs one to be finalized.
  itemPreparerId: string | null
  // Imported from the old system: read only, it can't be cancelled here (its stock is as the old system left it).
  isImported: boolean
  // The branch of the user who made it (useBranchName in pages/Admin/api.ts).
  branchId: number
  createdBy: string | null
  createdAt: string
  modifiedBy: string | null
  modifiedAt: string | null
  isDeleted: boolean
}

// The customer as the printed invoice shows it.
export interface InvoiceCustomer {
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
  vatNumber: string | null
  tinNumber: string | null
}

// The quotation's own figures for a product, to compare with the invoice's.
export interface QuotationLine {
  productId: string
  quantity: number
  unitPrice: number
  unitCost: number
  discountAmount: number
  lineTotal: number
  // The VAT percent an invoice line for this product keeps (the customer pays what was quoted).
  taxRate: number
}

interface Person {
  id: string
  name: string
}

export interface Invoice extends Omit<InvoiceSummary, "customer" | "quotation"> {
  customer: InvoiceCustomer
  items: InvoiceItem[]
  serialPicks: InvoiceSerialPick[]
  quotation: {
    id: number
    quotationNumber: string
    status: QuotationStatus
    grandTotal: number
    // The method a product added to the invoice that wasn't quoted follows.
    vatMethod: VatMethod
    createdAt: string
    items: QuotationLine[]
  } | null
  // Made on finalize; null for drafts and old invoices finalized without one.
  deliveryNote: { id: number; deliveryNoteNumber: string; status: DeliveryNoteStatus } | null
  creator: Person | null
  finalizer: Person | null
  canceller: Person | null
  cancelRequester: Person | null
  itemPreparer: Person | null
  // Decisions on requests to cancel it, oldest first.
  cancelApprovals: Approval[]
}

// What can change on a draft. The rest comes from the quotation.
export interface InvoiceFields {
  paymentMethod: PaymentMethod
  paymentDetails: string | null
  dueDate: string
  notes: string | null
  // At least one.
  items: QuotationItemInput[]
  // Not saved: the grand total the form showed. The server saves only if its own is the same, to the cent.
  expectedGrandTotal?: number
}

export interface NewInvoice extends InvoiceFields {
  quotationId: number
}

// With INVOICES.CREATE_DIRECT: no quotation, so the header is sent.
export interface NewDirectInvoice extends InvoiceFields {
  customerId: string
  salesManagerId: string
  deliveryLocation: string | null
}

// Drafts only. `items` replaces every line.
export type InvoiceUpdate = Partial<InvoiceFields> & { id: number }

export const invoiceNumberOf = (invoice: Pick<InvoiceSummary, "invoiceNumber" | "draftNumber">) =>
  invoice.invoiceNumber ?? invoice.draftNumber

// ─── Finding the invoice an item was sold on (GET /invoices/find, InvoiceFinder.tsx) ───
// Every detail given must match; at least one is needed. Text needs 3+ characters.
export interface InvoiceFinderParams {
  // A whole number, exactly (any case): a unit's, an accessory's or a pallet's serial, or an invoice, quotation,
  // delivery note or sales order number.
  reference?: string
  // Part of any of those numbers.
  number?: string
  // Part of the customer's name or code, or their phone in any format.
  customer?: string
  // Part of a product's name or SKU.
  product?: string
  // Finalized from / to these days ("2026-05-25"), both included.
  from?: string
  to?: string
  // The invoice total exactly, e.g. "245000.50".
  amount?: string
  limit?: number
}

export interface FoundUnit {
  id: number
  serialNumber: string
  // Its serial, an accessory's serial or its pallet matched the number searched for.
  matched: boolean
}

export interface FoundInvoiceLine {
  id: number
  lineNo: number
  productId: string
  product: { sku: string; title: string }
  description: string
  quantity: number
  unitPrice: number
  lineTotal: number
  warrantyEndsAt: string | null
  // The product's units sold on the invoice, how many matched, and at most 10 of them (the matched first).
  unitCount: number
  matchedCount: number
  units: FoundUnit[]
}

// A finalized invoice, with what tells a technician it is the customer's purchase.
export interface FoundInvoice {
  id: number
  invoiceNumber: string | null
  type: InvoiceType
  finalizedAt: string | null
  grandTotal: number
  // Made in the old system.
  isImported: boolean
  branchId: number
  customer: { id: string; code: string; name: string; phones: string[] }
  // A sale's; null on a warranty claim's invoice, which has warrantyClaim instead.
  salesOrder: { id: number; orderNumber: string } | null
  warrantyClaim: { id: number; troubleshootNumber: string } | null
  quotation: { id: number; quotationNumber: string } | null
  deliveryNote: { id: number; deliveryNoteNumber: string; status: DeliveryNoteStatus; issuedAt: string | null } | null
  lines: FoundInvoiceLine[]
}

// Newest first; `total` is how many match, which can be more than were sent.
export interface FoundInvoices {
  invoices: FoundInvoice[]
  total: number
}

// What a technician picked: the item, on its invoice line, and the unit when it has a serial the system knows.
export interface InvoicePick {
  invoice: FoundInvoice
  // null: the invoice itself, picked from one with no product lines (imported from the old system with its header only).
  line: FoundInvoiceLine | null
  unit: FoundUnit | null
}

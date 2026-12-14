import type { InvoiceCustomer, InvoiceItem, InvoiceStatus, PaymentMethod } from "@/pages/MoneyDocuments/Invoices/types"
import type { RepairReceivedNoteStatus } from "@/pages/RepairReceivedNotes/types"
import type { RepairStatus } from "@/pages/Repairs/types"

// A repair invoice (docs/plans/after-sales.md, D22) is an invoice for a completed repair: one line per spare part (no
// discounts) and the service charge, VAT on both. It has no quotation, sales order or delivery note, and moves no stock
// (the repair already took its parts out). A draft is the customer's price (its PDF); its payment or credit is confirmed
// (undone back to draft), then finalizing it issues the job; cancelling a finalized one brings the repair back to
// completed. Labels and
// helpers for its status and payment are the invoice's (pages/Invoices/types.ts).
interface Person {
  id: string
  name: string
}

// What a repair invoice shows of its repair and the repair's received note.
export interface RepairInvoiceRepair {
  id: number
  // "RP26DEC01000001"
  repairNumber: string
  status: RepairStatus
  repairReceivedNote: {
    id: number
    repairReceivedNoteNumber: string
    status: RepairReceivedNoteStatus
    isNonGp: boolean
    // A non-GP item: the customer typed on the note.
    customerName: string | null
    items: { model: string; serialNumber: string | null }[]
  }
}

export interface RepairInvoiceSummary {
  id: number
  // "IN26DEC01000003-draft", given on create.
  draftNumber: string
  // "IN26DEC01000014", given on finalize. Show invoiceNumberOf(invoice).
  invoiceNumber: string | null
  status: InvoiceStatus
  customerId: string
  customer: { id: string; code: string; name: string }
  repairId: number
  repair: RepairInvoiceRepair
  paymentMethod: PaymentMethod | null
  paymentDetails: string | null
  // "2026-12-08"
  dueDate: string
  // Without VAT.
  serviceCharge: number | null
  serviceTaxRate: number | null
  // The parts' subtotals plus the service charge, without VAT.
  subtotal: number
  // Always 0: repairs have no discounts.
  discountTotal: number
  taxTotal: number
  grandTotal: number
  // Internal, not printed.
  notes: string | null
  // Who confirmed its payment or credit; kept when cancelled, cleared when undone.
  confirmedBy: string | null
  confirmedAt: string | null
  finalizedBy: string | null
  // The invoice date printed on a finalized invoice.
  finalizedAt: string | null
  cancelledBy: string | null
  cancelledAt: string | null
  // The branch of the user who made it (useBranchName in pages/Admin/api.ts).
  branchId: number
  createdBy: string | null
  creator: Person | null
  createdAt: string
  modifiedBy: string | null
  modifiedAt: string | null
  isDeleted: boolean
}

export interface RepairInvoice extends Omit<RepairInvoiceSummary, "customer" | "repair"> {
  customer: InvoiceCustomer
  // One line per spare part of the repair, in its order.
  items: InvoiceItem[]
  repair: RepairInvoiceRepair & {
    reportDate: string
    technician: Person
    errorDescription: string | null
    repairTypes: string[]
    completedAt: string | null
    repairReceivedNote: RepairInvoiceRepair["repairReceivedNote"] & {
      receivedAt: string
      customerPhone: string | null
      // A GP item brought in by someone who isn't the customer.
      requesterName: string | null
    }
    // The serial units of its parts.
    units: { productId: string; serialNumber: string }[]
  }
  confirmer: Person | null
  finalizer: Person | null
  canceller: Person | null
}

// What can change on a draft.
export interface RepairInvoiceFields {
  customerId: string
  paymentMethod: PaymentMethod
  paymentDetails: string | null
  dueDate: string
  notes: string | null
  // Without VAT. Left out, it keeps its own (on create: the repair's). Changing it needs REPAIR_INVOICES.CHANGE_PRICES.
  serviceCharge?: number
  // A spare part's price without VAT; a part left out keeps its price (on create: its product's). Changing one needs
  // REPAIR_INVOICES.CHANGE_PRICES.
  prices?: { productId: string; unitPrice: number }[]
}

export interface NewRepairInvoice extends RepairInvoiceFields {
  // A completed repair without a live invoice.
  repairId: number
}

export type RepairInvoiceUpdate = Partial<RepairInvoiceFields> & { id: number }


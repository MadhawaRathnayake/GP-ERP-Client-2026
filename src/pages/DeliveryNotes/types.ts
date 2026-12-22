import type { InvoiceType } from "@/pages/MoneyDocuments/Invoices/types"

// Mirrors DeliveryNoteStatus in GP-ERP-Server/prisma/schema.prisma. A draft is made when a sales or warranty invoice is
// finalized; adding the item verifier, then the item issuer (a different user), issues it; then it is confirmed
// delivered. Only a draft can be cancelled (nothing moves); its invoice then gets a new note. An issued or delivered one
// never is: the goods have left.
export type DeliveryNoteStatus = "draft" | "issued" | "delivered" | "cancelled"

export const deliveryNoteStatusLabels: Record<DeliveryNoteStatus, string> = {
  draft: "Draft",
  issued: "Issued",
  delivered: "Delivered",
  cancelled: "Cancelled",
}

interface Person {
  id: string
  name: string
}

export interface DeliveryNoteSummary {
  id: number
  // "DN26DEC01000004-draft" until issued, then "DN26DEC01000002"; notes made before keep "GPDN-1", …
  deliveryNoteNumber: string
  invoiceId: number
  invoice: {
    id: number
    invoiceNumber: string | null
    type: InvoiceType
    // A warranty claim's invoice, opened at /warranty-invoices/:id (pages/WarrantyInvoices); null for any other.
    warrantyClaimId: number | null
    deliveryLocation: string | null
    finalizedAt: string | null
    customer: Person & { code: string }
  }
  status: DeliveryNoteStatus
  itemVerifierId: string | null
  itemVerifier: Person | null
  itemIssuerId: string | null
  itemIssuer: Person | null
  // Where the goods leave from: picked with the verifier, changeable until issued (useWarehouseName in pages/Admin/api.ts).
  warehouseId: number | null
  // When the issuer was added.
  issuedAt: string | null
  // Imported from the old system, whose verifier and issuer were typed names (kept below); they're linked to users only
  // where a user has that name, so an imported issued note can have no verifier or issuer user.
  isImported: boolean
  oldItemVerifierName: string | null
  oldItemIssuerName: string | null
  // Set while issued (a day, "2026-12-21"); the method is free text, as in the old system.
  dispatchDate: string | null
  deliveryMethod: string | null
  deliveredAt: string | null
  deliveredById: string | null
  deliveredBy: Person | null
  // Why the draft was cancelled; null on notes cancelled with their invoice before these rules.
  cancelReason: string | null
  cancelledBy: string | null
  cancelledAt: string | null
  // The branch of the user who finalized its invoice (useBranchName in pages/Admin/api.ts).
  branchId: number
  createdBy: string | null
  createdAt: string
  modifiedBy: string | null
  modifiedAt: string | null
  isDeleted: boolean
}

// The verifier / issuer to show: the user, or on an imported note the name the old system had.
export const verifierName = (note: DeliveryNoteSummary) => note.itemVerifier?.name ?? note.oldItemVerifierName ?? "—"

export const issuerName = (note: DeliveryNoteSummary) => note.itemIssuer?.name ?? note.oldItemIssuerName ?? "—"

// The products are the invoice's lines; the note has none of its own.
export interface DeliveryNote extends Omit<DeliveryNoteSummary, "invoice"> {
  invoice: DeliveryNoteSummary["invoice"] & {
    customer: Person & {
      code: string
      email: string | null
      phones: string[]
      houseNumber: string | null
      street: string | null
      city: string | null
      district: string | null
      country: string
    }
    items: {
      lineNo: number
      productId: string
      description: string
      quantity: number
      // Warranty starts on the invoice: its end date is set when the invoice is finalized.
      warrantyMonths: number
      warrantyEndsAt: string | null
      product: { sku: string; title: string; imageUrl: string | null }
    }[]
    // The units scanned on the invoice for its serial-numbered lines.
    serialPicks: {
      productId: string
      serialItem: {
        id: number
        serialNumber: string
        palletNumber: string | null
        // Where the unit is; null once issued.
        warehouseId: number | null
        accessories: { serialNumber: string; accessory: { name: string } }[]
      }
    }[]
  }
  creator: Person | null
  canceller: Person | null
}

// A user offered by the item verifier or item issuer dropdown (Admin → Dropdowns).
export interface DropdownUser {
  id: string
  name: string
}

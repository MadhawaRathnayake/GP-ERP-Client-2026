// Mirrors RepairReceivedNoteStatus in GP-ERP-Server/prisma/schema.prisma (docs/plans/after-sales.md): an item a customer
// brings in for repair is received; Confirm Repair makes it repairConfirmed; it can be cancelled, with a reason, until
// its repair is made (a later step adds the repair and the statuses after it).
export type RepairReceivedNoteStatus = "received" | "repairConfirmed" | "cancelled"

export const statusLabels: Record<RepairReceivedNoteStatus, string> = {
  received: "Received",
  repairConfirmed: "Repair confirmed",
  cancelled: "Cancelled",
}

// What the server lets happen in each status (repair-received-notes.rules.ts).
export const isEditable = (status: RepairReceivedNoteStatus) => status === "received"
export const isConfirmable = (status: RepairReceivedNoteStatus) => status === "received"
export const isCancellable = (status: RepairReceivedNoteStatus) => status === "received" || status === "repairConfirmed"

interface Person {
  id: string
  name: string
}

// A unit the system knows: what it is, the invoice it was sold on, and its warranty.
export interface SerialUnit {
  id: number
  serialNumber: string
  product: { id: string; sku: string; title: string }
  invoice: { id: number; invoiceNumber: string | null; customer: { id: string; code: string; name: string } } | null
  // "2027-05-25"; null when not sold or without warranty.
  warrantyEndsAt: string | null
}

export interface RepairReceivedNoteItem {
  id: number
  lineNo: number
  // The GP model, when it is one; its title and category are copied into model and category.
  productId: string | null
  product: { sku: string; title: string } | null
  model: string
  category: string | null
  serialNumber: string | null
  // Set when the serial is a unit the system knows.
  serialItemId: number | null
  serialItem: SerialUnit | null
  accessoriesReceived: string | null
}

export interface RepairReceivedNoteSummary {
  id: number
  // "RN26DEC01000001"
  repairReceivedNoteNumber: string
  // Bought elsewhere: the customer is typed (name, phone, address, email), not picked.
  isNonGp: boolean
  customerId: string | null
  customer: { id: string; code: string; name: string } | null
  customerName: string | null
  customerPhone: string | null
  customerAddress: string | null
  customerEmail: string | null
  // A GP item brought in by someone who isn't the customer (an end user of a dealer's sale): who they are.
  requesterName: string | null
  requesterPhone: string | null
  requesterAddress: string | null
  requesterNote: string | null
  receivedAt: string
  // The invoice the item was sold on (GP items).
  oldInvoiceId: number | null
  oldInvoiceNumber: string | null
  receivedById: string
  // The technician who took it in.
  receivedBy: Person
  initialObservations: string | null
  status: RepairReceivedNoteStatus
  items: { model: string; serialNumber: string | null }[]
  confirmedBy: string | null
  confirmedAt: string | null
  cancelReason: string | null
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

export interface RepairReceivedNote extends Omit<RepairReceivedNoteSummary, "customer" | "items"> {
  // A GP item's customer, with what the printed note shows.
  customer: {
    id: string
    code: string
    name: string
    phones: string[]
    email: string | null
    houseNumber: string | null
    street: string | null
    city: string | null
    district: string | null
  } | null
  items: RepairReceivedNoteItem[]
  confirmer: Person | null
  canceller: Person | null
}

export interface RepairReceivedNoteItemInput {
  // A GP model; or null with the model (and category) typed.
  productId: string | null
  model: string | null
  category: string | null
  // A unit the system knows is linked and sets the product; any other is kept as typed.
  serialNumber: string | null
  accessoriesReceived: string | null
}

export interface NewRepairReceivedNote {
  isNonGp: boolean
  // GP item: the customer picked. Non-GP: null, and the customer typed (name and phone required).
  customerId: string | null
  customerName: string | null
  customerPhone: string | null
  customerAddress: string | null
  customerEmail: string | null
  // GP items only: who brought it in, when not the customer. The name is required when any is set.
  requesterName: string | null
  requesterPhone: string | null
  requesterAddress: string | null
  requesterNote: string | null
  // When the item came in (ISO, with offset); not in the future.
  receivedAt: string
  // A finalized invoice; GP items only.
  oldInvoiceId: number | null
  receivedById: string
  initialObservations: string | null
  // In display order. On update, replaces every item.
  items: RepairReceivedNoteItemInput[]
}

export type RepairReceivedNoteUpdate = Partial<NewRepairReceivedNote> & { id: number }

// Who owns the item, in words: the GP customer, or the typed name.
export const customerNameOf = (note: Pick<RepairReceivedNoteSummary, "customer" | "customerName">) => note.customer?.name ?? note.customerName ?? ""

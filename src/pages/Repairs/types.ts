import type { InvoiceStatus } from "@/pages/MoneyDocuments/Invoices/types"
import type { RepairJobEvent, RepairReceivedNoteStatus } from "@/pages/RepairReceivedNotes/types"

// Mirrors RepairStatus in GP-ERP-Server/prisma/schema.prisma (docs/plans/after-sales.md, D19–D21): a repair is made in
// progress from a repair received note confirmed for repair; Complete makes it completed, Reopen brings it back in
// progress; finalizing its repair invoice makes it issued (D22), and cancelling that invoice brings it back to
// completed; it is cancelled with its whole job, from its note (Cancel job).
export type RepairStatus = "inProgress" | "completed" | "issued" | "cancelled"

export const statusLabels: Record<RepairStatus, string> = {
  inProgress: "In progress",
  completed: "Completed",
  issued: "Issued",
  cancelled: "Cancelled",
}

// What the server lets happen in each status (repairs.rules.ts).
export const isEditable = (status: RepairStatus) => status === "inProgress"

export const isReopenable = (status: RepairStatus) => status === "completed"

export const canInvoice = (status: RepairStatus) => status === "completed"

interface Person {
  id: string
  name: string
}

// What a repair shows of its repair received note, the head of the job.
export interface RepairNoteSummary {
  id: number
  repairReceivedNoteNumber: string
  status: RepairReceivedNoteStatus
  isNonGp: boolean
  customer: { id: string; code: string; name: string } | null
  customerName: string | null
  items: { model: string; serialNumber: string | null }[]
}

export interface RepairSummary {
  id: number
  // "RP26DEC01000001"
  repairNumber: string
  repairReceivedNoteId: number
  repairReceivedNote: RepairNoteSummary
  // "2026-12-08"
  reportDate: string
  technicianId: string
  technician: Person
  errorDescription: string | null
  // What was done, in words.
  repairTypes: string[]
  // Without VAT; required to complete.
  serviceCharge: number | null
  status: RepairStatus
  completedBy: string | null
  completedAt: string | null
  // The branch of the user who made it (useBranchName in pages/Admin/api.ts).
  branchId: number
  createdBy: string | null
  creator: Person | null
  createdAt: string
  modifiedBy: string | null
  modifiedAt: string | null
  isDeleted: boolean
}

export interface RepairPart {
  id: number
  lineNo: number
  productId: string
  product: { sku: string; title: string }
  // The product's tracking type when the part was added. A serial part needs a unit scanned for each before Complete;
  // a quantity part may have some.
  trackingType: "quantity" | "serial"
  warehouseId: number
  warehouse: { name: string }
  quantity: number
  units: { serialItemId: number; serialNumber: string }[]
}

export interface Repair extends Omit<RepairSummary, "repairReceivedNote"> {
  repairReceivedNote: RepairNoteSummary & {
    receivedAt: string
    oldInvoiceId: number | null
    oldInvoiceNumber: string | null
    customerPhone: string | null
    // A GP item brought in by someone who isn't the customer.
    requesterName: string | null
    initialObservations: string | null
    // Why the job is cancelled, while it is.
    cancelReason: string | null
  }
  parts: RepairPart[]
  completer: Person | null
  // Its repair invoices, newest first; at most one isn't cancelled (a draft or finalized one).
  invoices: { id: number; draftNumber: string; invoiceNumber: string | null; status: InvoiceStatus; grandTotal: number }[]
  // The whole job's history, oldest first.
  events: RepairJobEvent[]
}

export interface RepairPartInput {
  productId: string
  // The warehouse the part comes from (usually Replacement).
  warehouseId: number
  quantity: number
}

export interface RepairFields {
  // "2026-12-08"
  reportDate: string
  technicianId: string
  errorDescription: string | null
  repairTypes: string[]
  // Without VAT; null until it is known (Complete needs it).
  serviceCharge: number | null
  // In display order; on update, replaces every part.
  parts: RepairPartInput[]
}

export interface NewRepair extends RepairFields {
  // A repair received note confirmed for repair.
  repairReceivedNoteId: number
}

export type RepairUpdate = Partial<RepairFields> & { id: number }

// The serial-tracked parts still missing scanned units (Complete is refused until none are).
export const missingUnits = (repair: Pick<Repair, "parts">) =>
  repair.parts.filter((part) => part.trackingType === "serial").reduce((total, part) => total + part.quantity - part.units.length, 0)

// Who owns the item, in words: the GP customer, or the typed name.
export const repairCustomerName = (repair: Pick<RepairSummary, "repairReceivedNote">) =>
  repair.repairReceivedNote.customer?.name ?? repair.repairReceivedNote.customerName ?? ""

// The types of repair to choose from, per kind of item: the old repair form's lists (newRepair.js). Anything else is
// typed ("Other"). Only the words are saved, so a list can change without touching saved repairs.
export const repairTypeOptions: Record<string, string[]> = {
  "Solis Inverter": [
    "MC4 Damage",
    "AC Terminal Damage",
    "Com Port Damage",
    "Fan Damage",
    "Display Issue",
    "Physical Body Damage",
    "DC Switch Damage",
    "Firmware Issue",
  ],
  "Deye Inverter": [
    "Main Board Damage",
    "Auxiliary Board Damage",
    "Display Issue",
    "Relay Board Damage",
    "Control Board Issue",
    "Logger Card Issue",
    "Firmware Issue",
  ],
  "Dyness Battery": [
    "Signal BMS Damage",
    "Power BMS Damage",
    "WiFi Module Damage",
    "Indicator Issue",
    "Over Discharge",
    "Terminal Damage",
    "Firmware Issue",
  ],
  "Water Pump": ["Water Pump Issue", "Water Pump Control Unit Issue"],
  "Panel Cleaning Brush": ["Motor Issue", "Pump Issue", "Pole Adjuster Broken", "Pole Broken", "Power Supply Issue"],
}

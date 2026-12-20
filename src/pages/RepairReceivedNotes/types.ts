import type { LifecycleStep } from "@/components/LifecycleBar"

// Mirrors RepairReceivedNoteStatus in GP-ERP-Server/prisma/schema.prisma (docs/plans/after-sales.md, D20). The note is
// the head of its repair job, so its status says where the whole job is: received; Confirm Repair makes it
// repairConfirmed; making its repair repairCreated; completing the repair repairCompleted; finalizing its repair invoice
// issued (cancelling that invoice brings it back to repairCompleted). Cancel (with a reason) stops the whole job at any
// step before issued; Reopen brings it back to the step it was cancelled at.
export type RepairReceivedNoteStatus = "received" | "repairConfirmed" | "repairCreated" | "repairCompleted" | "issued" | "cancelled"

export const statusLabels: Record<RepairReceivedNoteStatus, string> = {
  received: "Received",
  repairConfirmed: "Repair confirmed",
  repairCreated: "Being repaired",
  repairCompleted: "Repaired",
  issued: "Issued",
  cancelled: "Cancelled",
}

// What the server lets happen in each status (repair-received-notes.rules.ts).
export const isEditable = (status: RepairReceivedNoteStatus) => status === "received"

export const isConfirmable = (status: RepairReceivedNoteStatus) => status === "received"

export const canCreateRepair = (status: RepairReceivedNoteStatus) => status === "repairConfirmed"

// An issued job's invoice is cancelled first; the server also refuses a job whose repair has a draft invoice.
export const isCancellable = (status: RepairReceivedNoteStatus) => status !== "cancelled" && status !== "issued"

export const isReopenable = (status: RepairReceivedNoteStatus) => status === "cancelled"

// One step of a repair job's history (oldest first). repairReopened: a completed repair back in progress; reopened: a
// cancelled job back where it was; the rest from invoiceCreated: what happened to its repair invoice.
export type RepairJobAction =
  | "received"
  | "confirmed"
  | "repairCreated"
  | "repairCompleted"
  | "repairReopened"
  | "invoiceCreated"
  | "paymentConfirmed"
  | "creditConfirmed"
  | "confirmationUndone"
  | "issued"
  | "invoiceCancelled"
  | "cancelled"
  | "reopened"

export const jobActionLabels: Record<RepairJobAction, string> = {
  received: "Received",
  confirmed: "Repair confirmed",
  repairCreated: "Repair created",
  repairCompleted: "Repair completed",
  repairReopened: "Repair reopened",
  invoiceCreated: "Invoice created",
  paymentConfirmed: "Invoice payment confirmed",
  creditConfirmed: "Invoice credit confirmed",
  confirmationUndone: "Invoice confirmation undone",
  issued: "Invoiced and issued",
  invoiceCancelled: "Invoice cancelled",
  cancelled: "Job cancelled",
  reopened: "Job reopened",
}

export interface RepairJobEvent {
  id: number
  action: RepairJobAction
  // Set when it was about the repair.
  repairId: number | null
  // The job's status before; null when the note was saved.
  fromStatus: RepairReceivedNoteStatus | null
  toStatus: RepairReceivedNoteStatus
  // Set on repairReopened, invoiceCancelled, cancelled and reopened.
  reason: string | null
  creator: { id: string; name: string } | null
  createdAt: string
}

// The job's steps in order, each with the history action that reaches it.
const jobSteps = [
  { status: "received", action: "received", label: "Received" },
  { status: "repairConfirmed", action: "confirmed", label: "Repair confirmed" },
  { status: "repairCreated", action: "repairCreated", label: "Repair created" },
  { status: "repairCompleted", action: "repairCompleted", label: "Repair completed" },
  { status: "issued", action: "issued", label: "Invoiced and issued" },
] as const satisfies readonly { status: RepairReceivedNoteStatus; action: RepairJobAction; label: string }[]

interface JobState {
  status: RepairReceivedNoteStatus
  receivedAt: string
  events: RepairJobEvent[]
  // Only the note's own page knows them: for a note saved before the job's history was kept.
  receivedBy?: string
  confirmedAt?: string | null
}

// The whole job's life as LifecycleBar steps, the same on the note's and the repair's page (plan D20). When and who come
// from the job's history, the latest time a step was reached. A cancelled job shows the steps it had reached, then
// Cancelled.
export function jobLifecycle(job: JobState): LifecycleStep[] {
  const latest = (action: RepairJobAction) => job.events.findLast((event) => event.action === action)
  const cancelled = job.status === "cancelled" ? latest("cancelled") : undefined
  // A note cancelled before the history was kept never had a repair: it went as far as its confirmation.
  const reachedStatus = job.status !== "cancelled" ? job.status : (cancelled?.fromStatus ?? (job.confirmedAt ? "repairConfirmed" : "received"))
  const reached = jobSteps.findIndex((step) => step.status === reachedStatus)
  const steps: LifecycleStep[] = []
  jobSteps.forEach((step, index) => {
    if (index > reached) {
      // A cancelled job shows only the steps it reached.
      if (job.status !== "cancelled") steps.push({ key: step.status, label: step.label, state: "pending" })
      return
    }
    const event = latest(step.action)
    // A note saved, or confirmed, before the history was kept has no event for it.
    const fallback = step.status === "received" ? { at: job.receivedAt, by: job.receivedBy } : step.status === "repairConfirmed" ? { at: job.confirmedAt } : {}
    steps.push({
      key: step.status,
      label: step.label,
      state: index === reached && job.status !== "cancelled" ? "current" : "done",
      at: event?.createdAt ?? fallback.at,
      // The note's own page names the technician who took the item in, not who typed the note.
      by: step.status === "received" ? (job.receivedBy ?? event?.creator?.name) : (event?.creator?.name ?? fallback.by),
    })
  })
  if (job.status === "cancelled") {
    steps.push({ key: "cancelled", label: "Cancelled", state: "stopped", at: cancelled?.createdAt, by: cancelled?.creator?.name })
  }
  return steps
}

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
  // Its repair, once made (at most one, ever).
  repair: { id: number; repairNumber: string; status: "inProgress" | "completed" | "issued" | "cancelled" } | null
  // The job's history, oldest first.
  events: RepairJobEvent[]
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

import { z } from "zod"

import type { LifecycleStep } from "@/components/LifecycleBar"

// Mirrors TroubleshootStatus in GP-ERP-Server/prisma/schema.prisma (docs/plans/after-sales.md §3.2): a warranty claim for
// a faulty inverter. inProgress (the fault report is being made and sent to the manufacturer) → replacementConfirmed
// (Confirm Replacement: the manufacturer approved it) → emailSent (the customer was emailed the acceptance letter; it can
// be sent again) → issued (the replacement unit went out). Cancelled, with a reason, from any step before issued.
export type TroubleshootStatus = "inProgress" | "replacementConfirmed" | "emailSent" | "issued" | "cancelled"

export const statusLabels: Record<TroubleshootStatus, string> = {
  inProgress: "In progress",
  replacementConfirmed: "Replacement confirmed",
  emailSent: "Email sent",
  issued: "Issued",
  cancelled: "Cancelled",
}

// What the server lets happen in each status (STATUSES_FOR in troubleshoots.rules.ts).
const statusesFor = {
  // Until the customer is emailed: the report and the letter may still be corrected.
  edit: ["inProgress", "replacementConfirmed"],
  confirmReplacement: ["inProgress"],
  // Sent again from emailSent (e.g. to another address).
  sendEmail: ["replacementConfirmed", "emailSent"],
  setFee: ["inProgress", "replacementConfirmed", "emailSent"],
  cancel: ["inProgress", "replacementConfirmed", "emailSent"],
  // Nothing has happened yet; after that it is cancelled, so its history stays.
  delete: ["inProgress"],
} as const satisfies Record<string, readonly TroubleshootStatus[]>

export type TroubleshootAction = keyof typeof statusesFor

export const allows = (action: TroubleshootAction, status: TroubleshootStatus) =>
  (statusesFor[action] as readonly TroubleshootStatus[]).includes(status)

export type TroubleshootEventAction = "created" | "replacementConfirmed" | "emailSent" | "feeSet" | "cancelled"

export const eventLabels: Record<TroubleshootEventAction, string> = {
  created: "Created",
  replacementConfirmed: "Replacement confirmed",
  emailSent: "Email sent",
  feeSet: "Fee changed",
  cancelled: "Cancelled",
}

export interface TroubleshootEvent {
  id: number
  action: TroubleshootEventAction
  // The status before; null when it was saved.
  fromStatus: TroubleshootStatus | null
  toStatus: TroubleshootStatus
  // cancelled: the reason; emailSent: who it went to; feeSet: the new fee ("2500.00"), or "No fee" when removed.
  detail: string | null
  creator: Person | null
  createdAt: string
}

interface Person {
  id: string
  name: string
}

export type GridPhase = "single" | "three"
export type GridSystem = "TT" | "TN" | "IT"

export const gridPhaseLabels: Record<GridPhase, string> = { single: "Single phase", three: "Three phase" }
export const gridSystemLabels: Record<GridSystem, string> = { TT: "TT (5 wire)", TN: "TN (4 wire)", IT: "IT (3 wire)" }

export interface BatteryCell {
  cell: string
  voltage: string
}

export interface TroubleshootSummary {
  id: number
  // "TS26DEC01000001"
  troubleshootNumber: string
  // Bought elsewhere: the customer is typed (name, phone, email), not picked.
  isNonGp: boolean
  customerId: string | null
  customer: { id: string; code: string; name: string } | null
  customerName: string | null
  customerPhone: string | null
  customerEmail: string | null
  // GP unit: the invoice it was sold on.
  oldInvoiceId: number | null
  oldInvoiceNumber: string | null
  // The faulty unit, when the system knows its serial.
  serialItemId: number | null
  serialNumber: string | null
  productId: string | null
  model: string
  reportedAt: string
  installerName: string
  city: string
  // The manufacturer's claim or RMA number, given at Confirm Replacement.
  manufacturerReference: string | null
  // What the customer pays for the claim, without VAT; null: no fee. The server's amount: shown with format.money only.
  fee: number | null
  status: TroubleshootStatus
  confirmedBy: string | null
  confirmedAt: string | null
  emailSentBy: string | null
  // When the last replacement email was sent, and to whom.
  emailSentAt: string | null
  emailTo: string | null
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

// The fault report's own fields: what the form edits and the printed forms show.
export interface FaultReport {
  // "2025-01-10"
  installationDate: string
  distributorName: string
  country: string
  gridStandard: string | null
  softwareVersion: string | null
  // DC insulation (ISO) check passed; null: not checked.
  dcInsulationOk: boolean | null
  errorDisplay: string | null
  errorCode: string | null
  errorMessage: string | null
  ledPower: boolean
  ledOperation: boolean
  ledAlarm: boolean
  // null: not looked at.
  displayOn: boolean | null
  acVoltageL1: string | null
  acVoltageL2: string | null
  acVoltageL3: string | null
  acVoltageNPe: string | null
  gridPhase: GridPhase | null
  gridSystem: GridSystem | null
  pvVoltageDc1: string | null
  pvVoltageDc2: string | null
  pvVoltageDc3: string | null
  pvVoltageDc4: string | null
  batteryVoltage: string | null
  batteryCellVoltages: BatteryCell[]
  // Who checked it on site.
  technicianName: string | null
  technicianPhone: string | null
  technicianEmail: string | null
  // At most 5.
  installerComments: string[]
  // Whose site it is installed at.
  endUserName: string | null
  endUserPhone: string | null
  endUserEmail: string | null
}

export interface Troubleshoot extends Omit<TroubleshootSummary, "customer">, FaultReport {
  // GP unit: the customer, with what the printed report shows.
  customer: { id: string; code: string; name: string; phones: string[]; email: string | null } | null
  product: { sku: string; title: string } | null
  // The last replacement email sent.
  emailCc: string[]
  emailSubject: string | null
  emailBody: string | null
  confirmer: Person | null
  emailSender: Person | null
  canceller: Person | null
  // The history, oldest first.
  events: TroubleshootEvent[]
}

export interface NewTroubleshoot extends FaultReport {
  isNonGp: boolean
  // GP unit: the customer picked, and the serial required. Non-GP: null, the customer typed (name and phone required).
  customerId: string | null
  customerName: string | null
  customerPhone: string | null
  customerEmail: string | null
  // A finalized invoice to this customer; GP units only. A serial Gunda Power sold must have been sold on it.
  oldInvoiceId: number | null
  // A unit the system knows is linked and sets the product.
  serialNumber: string | null
  // The GP model; or null with the model typed.
  productId: string | null
  model: string | null
  // ISO, with offset; not in the future.
  reportedAt: string
  installerName: string
  city: string
}

export type TroubleshootUpdate = Partial<NewTroubleshoot> & { id: number }

// GET /troubleshoots/:id/email: the replacement email as it would be sent now.
export interface EmailDraft {
  from: string
  // The customer's address; null when the system doesn't have one (typed on the page).
  to: string | null
  // Admin → Company settings' after-sales CC list, and a GP unit's sales manager.
  cc: string[]
  subject: string
  // The last one sent, else the template for a GP or non-GP unit. Plain text; the server adds the signature.
  body: string
  // The customer acceptance letter attached.
  attachmentName: string
  // false: the server has no mail settings, so sending is refused.
  configured: boolean
}

export interface SendEmail {
  to: string
  cc: string[]
  subject: string
  body: string
}

// Who owns the unit, in words: the GP customer, or the typed name.
export const customerNameOf = (troubleshoot: Pick<TroubleshootSummary, "customer" | "customerName">) =>
  troubleshoot.customer?.name ?? troubleshoot.customerName ?? ""

// The error codes inverters show, as the old form's "select from the list" offered them (invErrorCodes.js). Picking one
// fills the error message; any other code is typed.
export const knownErrorCodes: Record<string, string> = {
  "1010": "OV-G-V01",
  "1011": "UN-G-V 01",
  "1013": "Grid Under Frequency",
  "1018": "OVG-V-I",
  "1019": "IGFOL-F",
  "1021": "OV-BUS",
  "1022": "UNB-BUS",
  "1023": "DC Bus Under Voltage 01,02",
  "1025": "OV-DCA-I",
  "1027": "DC-INTF",
  "1028": "REVERS - DC",
  "1030": "GRID INTF",
  "1032": "OVER TEM",
  "1033": "PV ISOLATION PRO 01,02",
  "1034": "Leakage Current Protection 01,02,03,04",
  "1035": "RELAY-CHEK-FAIL",
  "1036": "DSP-B-Com-Fau",
  "1037": "DC INJ-FAULT",
  "1038": "12Power-FAULT",
  "1039": "ILeak-Check",
  "103A": "UN-TEM",
  "1040": "AFCI-Check",
  "1046": "GRID INTF02",
  "1047": "IG-AD",
  "2019H": "MET_SEL_FAIL",
  "201AH": "CT Fault",
  "201BH": "DRM_CTL_Off",
  "201H": "DRM_LINK_FAIL",
  "2041H": "AFCI-Comm-Fail",
  "2042H": "AFCI-CTModule-Fail",
  "2043H": "State 2 excursion",
  IFC001: "Low Production",
  IFC002: "Tripped AC Side",
  IFC003: "Burnt Mark",
  IFC004: "Only Generating 20W",
  IFC005: "Continuously Soft Run",
  IFC006: "Continuously PID Repairing",
  IFC007: "Inverter is NO POWER",
  IFC008: "Fan-H-Alarm",
  IFC009: "Meter Com Fail",
  IFC010: "Some MPPT Not working",
}

// The claim's steps in order, each with the history action that reaches it.
const claimSteps = [
  { status: "inProgress", action: "created", label: "Reported" },
  { status: "replacementConfirmed", action: "replacementConfirmed", label: "Replacement confirmed" },
  { status: "emailSent", action: "emailSent", label: "Customer emailed" },
  { status: "issued", action: null, label: "Replacement issued" },
] as const satisfies readonly { status: TroubleshootStatus; action: TroubleshootEventAction | null; label: string }[]

// The claim's life as LifecycleBar steps: when and who from its history (the latest time each step was reached). A
// cancelled claim shows the steps it reached, then Cancelled.
export function claimLifecycle(troubleshoot: Pick<Troubleshoot, "status" | "events">): LifecycleStep[] {
  const { status, events } = troubleshoot
  const latest = (action: TroubleshootEventAction) => events.findLast((event) => event.action === action)
  const cancelled = status === "cancelled" ? latest("cancelled") : undefined
  const reachedStatus = status === "cancelled" ? (cancelled?.fromStatus ?? "inProgress") : status
  const reached = claimSteps.findIndex((step) => step.status === reachedStatus)

  const steps: LifecycleStep[] = []
  claimSteps.forEach((step, index) => {
    if (index > reached) {
      if (status !== "cancelled") steps.push({ key: step.status, label: step.label, state: "pending" })
      return
    }
    const event = step.action ? latest(step.action) : undefined
    steps.push({
      key: step.status,
      label: step.label,
      state: index === reached && status !== "cancelled" ? "current" : "done",
      at: event?.createdAt,
      by: event?.creator?.name,
    })
  })
  if (status === "cancelled") {
    steps.push({ key: "cancelled", label: "Cancelled", state: "stopped", at: cancelled?.createdAt, by: cancelled?.creator?.name })
  }
  return steps
}

// The message the team posts in the manufacturer's WhatsApp group, as the old form wrote it.
export function whatsAppMessage(troubleshoot: Troubleshoot) {
  const fault = [troubleshoot.errorCode, troubleshoot.errorMessage].filter(Boolean).join(" - ")
  const email = troubleshoot.customer ? troubleshoot.customer.email : troubleshoot.customerEmail
  return [
    `Company - ${troubleshoot.installerName}`,
    `SN - ${troubleshoot.serialNumber ?? ""}`,
    `Model - ${troubleshoot.model}`,
    `GP No - ${troubleshoot.isNonGp ? "Not GP" : "GP"}`,
    `Fault - ${fault}`,
    `Email - ${email ?? ""}`,
  ].join("\n")
}

// Email addresses typed as a list (one per line, or separated by commas, semicolons or spaces), each once, ignoring
// case, as the server keeps them.
export function splitEmails(text: string): string[] {
  const addresses = text
    .split(/[\s,;]+/)
    .map((part) => part.replace(/[<>]/g, "").toLowerCase())
    .filter(Boolean)
  return [...new Set(addresses)]
}

// The server's own check (z.email()), so an address it would refuse is marked on the field before sending.
export const isEmail = (address: string) => z.email().safeParse(address).success

// The day of a moment on this computer's calendar, as date inputs and the printed forms show days: "2026-12-09".
export function localDay(moment: Date | string) {
  const date = new Date(moment)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export const pad = (value: number) => String(value).padStart(2, "0")

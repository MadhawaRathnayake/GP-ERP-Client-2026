import { company } from "@/app/company"
import type { InvoiceCustomer, InvoiceItem, InvoiceSerialPick, InvoiceStatus, PaymentMethod, WarrantyChoice } from "@/pages/MoneyDocuments/Invoices/types"
import type { TroubleshootStatus } from "@/pages/Troubleshoots/types"

// A warranty invoice (docs/plans/after-sales.md D5, D24, D26) issues a warranty claim's replacement: every claim is
// issued on one, 0.00 when free. Its lines are the replacement products at 0.00, each with the warranty the new unit
// gets; the claim's fee, if any, is its charge (VAT unless left off). The unit is scanned on the draft; a 0.00 draft is
// finalized at once, one with a fee once its payment or credit is confirmed. Finalizing sells the unit to the customer
// and makes a delivery note; issuing that note issues the claim. Cancelling a finalized one is the Reverse issue: the
// unit goes back into stock and the claim back to waiting for its invoice. Status and payment labels are the invoice's
// (pages/Invoices/types.ts).
interface Person {
  id: string
  name: string
}

// What a warranty invoice shows of its claim.
export interface WarrantyClaimSummary {
  id: number
  // "TS26DEC01000001"
  troubleshootNumber: string
  status: TroubleshootStatus
  isNonGp: boolean
  // A non-GP claim: the customer typed on it.
  customerName: string | null
  // The faulty unit.
  serialNumber: string | null
  model: string
}

export interface WarrantyInvoiceSummary {
  id: number
  // "IN26DEC01000003-draft", given on create.
  draftNumber: string
  // "IN26DEC01000014", given on finalize. Show invoiceNumberOf(invoice).
  invoiceNumber: string | null
  status: InvoiceStatus
  customerId: string
  customer: { id: string; code: string; name: string }
  warrantyClaimId: number
  warrantyClaim: WarrantyClaimSummary
  paymentMethod: PaymentMethod | null
  paymentDetails: string | null
  // "2026-12-09"
  dueDate: string
  // The fee without VAT; null: no fee (the invoice is 0.00).
  serviceCharge: number | null
  // VAT percent on the fee: the settings' rate, or 0 when no VAT is added; null without a fee.
  serviceTaxRate: number | null
  subtotal: number
  // Always 0.
  discountTotal: number
  taxTotal: number
  // 0 for a free claim.
  grandTotal: number
  // Internal, not printed.
  notes: string | null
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

export interface WarrantyInvoice extends Omit<WarrantyInvoiceSummary, "customer" | "warrantyClaim"> {
  customer: InvoiceCustomer
  // The replacement products, each at 0.00 with the warranty its unit gets.
  items: InvoiceItem[]
  // The replacement units scanned (picked on the draft, sold once finalized).
  serialPicks: InvoiceSerialPick[]
  // GP claim: the invoice the faulty unit was sold on.
  oldInvoiceId: number | null
  oldInvoiceNumber: string | null
  // The faulty unit, when the system knows it.
  oldSerialItemId: number | null
  oldSerialNumber: string | null
  productModel: string | null
  warrantyClaim: WarrantyClaimSummary & {
    faultyUnitReceived: boolean
    letterReceived: boolean
    // "YYYY-MM-DD": when the faulty unit's warranty ends (the rest choice); null when unknown.
    faultyWarrantyEndsAt: string | null
    // When the faulty unit was sold.
    oldInvoiceFinalizedAt: string | null
  }
  deliveryNote: { id: number; deliveryNoteNumber: string; status: string } | null
  confirmer: Person | null
  finalizer: Person | null
  canceller: Person | null
}

// The warranty a replacement line gets (D24): `months` for other, a `reason` for other and none.
export interface LineWarranty {
  choice: WarrantyChoice
  months?: number
  reason?: string | null
}

export interface ReplacementLine {
  productId: string
  quantity: number
  warranty: LineWarranty
}

// What can change on a draft.
export interface WarrantyInvoiceFields {
  // A GP claim's is its own customer (the server refuses another); a non-GP claim's is picked.
  customerId: string
  paymentMethod: PaymentMethod | null
  paymentDetails: string | null
  dueDate: string
  notes: string | null
  // Without VAT; null: no fee.
  fee: number | null
  // VAT at the settings' rate on the fee; false for e.g. a delivery charge.
  addVat: boolean
  // Sending them replaces every line.
  lines: ReplacementLine[]
  faultyUnitReceived: boolean
  letterReceived: boolean
}

export interface NewWarrantyInvoice extends WarrantyInvoiceFields {
  // A troubleshoot confirmed for replacement (emailed or not) without a live warranty invoice.
  troubleshootId: number
}

export type WarrantyInvoiceUpdate = Partial<WarrantyInvoiceFields> & { id: number }

// ─── The replacement unit's warranty (D24) ───
// The server decides (lineWarranty, warrantyEnd in warranty-invoices.rules.ts); these mirror it so the form can say,
// before saving, which choices can be had and when each would end. Dates are "YYYY-MM-DD" days in the company's timezone.
export const warrantyChoiceLabels: Record<WarrantyChoice, string> = {
  rest: "Rest of the original warranty",
  full: "A new full warranty",
  other: "Another period",
  none: "No warranty",
}

// Every choice, in the order the form offers them.
export const warrantyChoices = Object.keys(warrantyChoiceLabels) as WarrantyChoice[]

// What a line's warranty is measured against.
export interface WarrantyFacts {
  today: string
  // When the faulty unit's warranty ends; null when the system doesn't know (no GP sale, or one with no warranty).
  faultyEndsAt: string | null
  // The replacement product's own warranty.
  productMonths: number
}

/** Why `choice` can't be had, in words; null when it can. Other and none also need a reason, asked for by the form. */

export function unavailableBecause(choice: WarrantyChoice, facts: WarrantyFacts, formatDate: (day: string) => string): string | null {
  if (choice === "rest") {
    if (facts.faultyEndsAt === null) return `No ${company.name} sale with a warranty for this unit`
    // Still offered on its last day, as the server does.
    if (facts.faultyEndsAt < facts.today) return `Ended on ${formatDate(facts.faultyEndsAt)}`
  }
  if (choice === "full" && facts.productMonths <= 0) return "The replacement product has no warranty of its own"
  return null
}

/** When the new unit's warranty would end if finalized today; null for none (and other without months). */

export function warrantyEndPreview(warranty: LineWarranty, facts: WarrantyFacts): string | null {
  switch (warranty.choice) {
    case "rest":
      return facts.faultyEndsAt
    case "full":
      return facts.productMonths > 0 ? addMonths(facts.today, facts.productMonths) : null
    case "other":
      return warranty.months && warranty.months > 0 ? addMonths(facts.today, warranty.months) : null
    case "none":
      return null
  }
}

/**
 * The day `months` later; a day the month doesn't have becomes its last (31 Jan + 1 month → 28/29 Feb), as the server's
 * addMonths.
 */

export function addMonths(day: string, months: number): string {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number]
  const target = new Date(Date.UTC(year, month - 1 + months, 1))
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(date, lastDay))
  return target.toISOString().slice(0, 10)
}

/** Whole months from `from` to `to` (0 when `to` is earlier). */

export function monthsBetween(from: string, to: string): number {
  if (to <= from) return 0
  const [fromYear, fromMonth] = from.split("-").map(Number) as [number, number]
  const [toYear, toMonth] = to.split("-").map(Number) as [number, number]
  const months = (toYear - fromYear) * 12 + (toMonth - fromMonth)
  return addMonths(from, months) > to ? months - 1 : months
}

/** A saved line's warranty in words, for the page and the PDF: "A new full warranty of 10 years", "6 months (reason)". */

export function lineWarrantyWords(line: Pick<InvoiceItem, "warrantyChoice" | "warrantyMonths" | "warrantyReason">): string {
  switch (line.warrantyChoice) {
    case "rest":
      return warrantyChoiceLabels.rest
    case "full":
      return `A new full warranty of ${durationWords(line.warrantyMonths)}`
    case "other":
      return `${durationWords(line.warrantyMonths)} (${line.warrantyReason ?? ""})`
    case "none":
      return `No warranty (${line.warrantyReason ?? ""})`
    case null:
      return ""
  }
}

/** The day `iso` falls on in the company's timezone (useSettings().data?.timezone), "YYYY-MM-DD". */
export const dayIn = (iso: string, timeZone: string | undefined) => new Date(iso).toLocaleDateString("en-CA", { timeZone })

/** "4 years 9 months", "1 year", "3 months"; "less than a month" for 0. */

export function durationWords(months: number): string {
  if (months <= 0) return "less than a month"
  const years = Math.floor(months / 12)
  const rest = months % 12
  const parts = [years > 0 && `${years} year${years === 1 ? "" : "s"}`, rest > 0 && `${rest} month${rest === 1 ? "" : "s"}`]
  return parts.filter(Boolean).join(" ")
}

/**
 * The rest choice's sum (D24): the faulty unit's warranty, how much of it is used and how much is left today, in whole
 * months. Left is the total less used, so the two add up to the warranty (the exact end date is shown beside them).
 */

export function restOfWarranty(soldOn: string, endsAt: string, today: string) {
  const total = monthsBetween(soldOn, endsAt)
  const used = Math.min(monthsBetween(soldOn, today), total)
  return { total, used, left: total - used }
}

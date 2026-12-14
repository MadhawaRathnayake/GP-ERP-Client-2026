import { z } from "zod"

import type { Settings } from "@/app/settings"
import {
  AmountError,
  documentAmounts,
  formatHundredths,
  lineVatRate,
  parseHundredths,
  type DocumentAmounts,
  type LineInput,
} from "@/lib/documentAmounts"
import { ApiError } from "@/lib/http"
import type { ServerFigures } from "@/components/DocumentAmounts"

// Product lines, shared by the quotation form (CreateQuotationPage.tsx) and the invoice form
// (pages/Invoices/CreateInvoicePage.tsx), which edit lines the same way.

export const optionalAmount = z.string().regex(/^(\d+(\.\d{1,2})?)?$/, "Enter an amount, e.g. 1250.50")

// Half-up to 2 decimals, like the server.
const round = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100

export interface LineValues {
  price: number
  quantity: string
  specialPrice: string
  discount: string
  discountType: "percentage" | "fixed"
}

// Preview of the server's sums (GP-ERP-Server quotations.amounts.ts): the discount comes off the line, then VAT is
// added to what's left. The server saves its own figures.
export function lineAmounts(line: LineValues, vatRate: number) {
  const unitPrice = line.specialPrice === "" ? line.price : Number(line.specialPrice)
  const subtotal = round(unitPrice * (Number(line.quantity) || 0))
  const value = Number(line.discount) || 0
  const discount = round(line.discountType === "percentage" ? (subtotal * value) / 100 : value)
  const tax = round(((subtotal - discount) * vatRate) / 100)
  return { subtotal, discount, tax, total: subtotal - discount + tax }
}

// Number fields are typed as text and converted on submit. sku is shown, not sent. price is the product's price for a
// new line and the saved price for an existing one; specialPrice replaces it when filled in.
export const lineSchema = z
  .object({
    productId: z.string(),
    sku: z.string(),
    description: z.string(),
    price: z.number(),
    quantity: z.string().regex(/^[1-9]\d*$/, "At least 1"),
    specialPrice: optionalAmount,
    discount: optionalAmount,
    discountType: z.enum(["percentage", "fixed"]),
  })
  .superRefine((line, ctx) => {
    if (line.discountType === "percentage" && Number(line.discount) > 100) {
      ctx.addIssue({ code: "custom", path: ["discount"], message: "Up to 100%" })
    } else if (line.discountType === "fixed") {
      const { subtotal, discount } = lineAmounts(line, 0)
      if (discount > subtotal) ctx.addIssue({ code: "custom", path: ["discount"], message: "More than the line" })
    }
  })

// ── The figures the server will save (calculation version 2) ───────────────────────────────────────────────────────
// The form's totals and each line's breakdown come from the same calculation as the server's
// (GP-ERP-Server/docs/decisions/document-amounts.md), in whole cents, so they match it to the cent.

/** An amount the server sent (a number with up to 2 decimals) in cents: 1250.5 → 125050n. */
export function toCents(amount: number): bigint {
  return parseHundredths(amount.toFixed(2)) ?? 0n
}

/** Cents as a number, for format.money and for sending: 125050n → 1250.5. */
export function fromCents(cents: bigint): number {
  return Number(formatHundredths(cents))
}

/** The VAT rate a line gets now: the company's, or with "each product's own rate" the product's when it has one. */
export function vatRateFor(settings: Pick<Settings, "vatMethod" | "vatRate">, productVatRate: number | null | undefined) {
  return lineVatRate(settings.vatMethod, toCents(settings.vatRate), productVatRate == null ? null : toCents(productVatRate))
}

/**
 * Every line's figures and the totals, as the server will work them out. null while a line can't be calculated yet
 * (a box empty or mistyped, a discount more than the line): the form's own messages say what to fix.
 */
export function previewAmounts<Line extends LineValues>(
  lines: Line[],
  rateOf: (line: Line) => bigint,
): DocumentAmounts<LineInput & { values: Line }> | null {
  const inputs: (LineInput & { values: Line })[] = []
  for (const line of lines) {
    const unitPrice = line.specialPrice === "" ? toCents(line.price) : parseHundredths(line.specialPrice)
    const discountValue = line.discount === "" ? 0n : parseHundredths(line.discount)
    if (!/^[1-9]\d*$/.test(line.quantity) || unitPrice === null || discountValue === null) return null
    inputs.push({
      values: line,
      quantity: BigInt(line.quantity),
      unitPrice,
      discountType: discountValue === 0n ? "none" : line.discountType,
      discountValue,
      vatRate: rateOf(line),
    })
  }
  try {
    return documentAmounts(inputs)
  } catch (error) {
    if (error instanceof AmountError) return null
    throw error
  }
}

/** The server's figures, when `error` is its answer that the totals changed; null for any other error. */
export function serverFiguresOf(error: unknown): ServerFigures | null {
  if (!(error instanceof ApiError) || error.code !== "TOTALS_CHANGED") return null
  return error.details as ServerFigures
}

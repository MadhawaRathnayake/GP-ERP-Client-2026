import type { Settings } from "@/app/settings"
import {
  AmountError,
  documentAmounts,
  formatHundredths,
  lineVatRate,
  parseHundredths,
  type DocumentAmounts,
  type LineInput,
} from "./documentAmounts"
import type { LineValues } from "./lineForm"

// A form's figures before saving (calculation version 2): the same calculation as the server's
// (GP-ERP-Server/docs/decisions/document-amounts.md), in whole cents, so they match it to the cent. A preview only:
// a saved document shows the server's figures.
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

export type Preview = DocumentAmounts<LineInput & { values: LineValues }>

/**
 * Every line's figures and the totals, as the server will work them out. null while a line can't be calculated yet
 * (a box empty or mistyped, a discount more than the line): the form's own messages say what to fix.
 */

export function previewAmounts<Line extends LineValues>(lines: Line[], rateOf: (line: Line) => bigint): Preview | null {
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

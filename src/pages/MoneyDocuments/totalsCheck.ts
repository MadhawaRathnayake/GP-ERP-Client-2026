import { useQueryClient } from "@tanstack/react-query"
import { useState } from "react"

import { ApiError } from "@/lib/http"

import type { DocumentAmounts } from "./documentAmounts"

// A form sends the grand total it showed (expectedGrandTotal). When the server's differs (a product's price or a VAT
// rate changed meanwhile) it saves nothing and answers 409 TOTALS_CHANGED with its own figures (GP-ERP-Server
// #money/cents.ts); the form shows them in TotalsChangedDialog and can save with them in one click.

export interface ServerFigures {
  lines: {
    lineNo: number
    productId: string
    taxRate: number
    subtotal: number
    discountAmount: number
    taxAmount: number
    lineTotal: number
  }[]
  subtotal: number
  discountTotal: number
  taxTotal: number
  grandTotal: number
}

/** The server's figures, when `error` is its answer that the totals changed; null for any other error. */
export function serverFiguresOf(error: unknown): ServerFigures | null {
  if (!(error instanceof ApiError) || error.code !== "TOTALS_CHANGED") return null
  return error.details as ServerFigures
}

export interface ChangedTotals<Values> {
  figures: ServerFigures
  // The form's values when it tried to save, to save again with the server's figures.
  values: Values
  // The figures the form showed; null when it couldn't work them out.
  shown: DocumentAmounts | null
}

/**
 * The form's side of the check: `onSaveError(values, shown)` is the save's catch; `changed` is set when the server's
 * figures differed, for TotalsChangedDialog. Any other error was already shown by the save's own toast.
 */
export function useTotalsCheck<Values>() {
  const queryClient = useQueryClient()
  const [changed, setChanged] = useState<ChangedTotals<Values> | null>(null)

  const onSaveError = (values: Values, shown: DocumentAmounts | null) => (error: unknown) => {
    const figures = serverFiguresOf(error)
    if (!figures) return
    setChanged({ figures, values, shown })
    // The company's VAT may have changed: the next preview uses the new settings. Products update live on their own.
    void queryClient.invalidateQueries({ queryKey: ["settings"] })
  }

  return { changed, clear: () => setChanged(null), onSaveError }
}

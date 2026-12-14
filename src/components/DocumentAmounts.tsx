import { useFormat } from "@/app/settings"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { DocumentAmounts } from "@/lib/documentAmounts"
import { fromCents, toCents } from "@/pages/Quotations/lines"

// A document's amounts on screen (quotations and invoices; rules in GP-ERP-Server/docs/decisions/document-amounts.md).

/**
 * The server's figures when the grand total a form showed wasn't its own (409 TOTALS_CHANGED, GP-ERP-Server
 * #money/cents.ts): nothing was saved. Read from the error with serverFiguresOf (pages/Quotations/lines.ts).
 */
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


// One line's figures in a row of small text: discount first, then VAT on what's left (the server's order).
export function LineBreakdown(props: { subtotal: number; discount: number; taxable: number; vatRate: number; vat: number; total: number }) {
  const { subtotal, discount, taxable, vatRate, vat, total } = props
  const format = useFormat()
  const parts: [string, number][] = [
    ["Subtotal", subtotal],
    ["Discount", -discount || 0],
    ["After discount", taxable],
    [`VAT ${vatRate}%`, vat],
  ]
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {parts.map(([label, value]) => (
        <span key={label}>
          {label} <span className="text-foreground tabular-nums">{format.money(value)}</span>
        </span>
      ))}
      <span>
        Total <span className="font-semibold text-foreground tabular-nums">{format.money(total)}</span>
      </span>
    </p>
  )
}

// The server's figures differ from the ones the form showed, so nothing was saved (docs/plans/document-amounts.md D9):
// shows where they differ, and saves with the server's figures in one click.
export function TotalsChangedDialog({
  figures,
  shown,
  descriptions,
  pending,
  onClose,
  onSave,
}: {
  figures: ServerFigures
  // The figures the form showed; null when it couldn't work them out.
  shown: DocumentAmounts | null
  // Each line's description, in line order.
  descriptions: string[]
  pending: boolean
  onClose: () => void
  onSave: () => void
}) {
  const format = useFormat()
  const changed = figures.lines.filter((line, index) => {
    const before = shown?.lines[index]
    return !before || toCents(line.lineTotal) !== before.total || toCents(line.taxRate) !== before.vatRate
  })
  const shownMoney = (cents: bigint | undefined) => (cents === undefined ? "—" : format.money(fromCents(cents)))

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>The figures changed</DialogTitle>
          <DialogDescription>
            Nothing was saved. A product&apos;s price or a VAT rate (the company&apos;s, or a product&apos;s own) changed since you
            opened the form, so the saved figures would differ from the ones you saw.
          </DialogDescription>
        </DialogHeader>
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="[&>th]:py-1.5 [&>th]:font-medium">
              <th className="text-left">Line</th>
              <th className="text-right">You saw</th>
              <th className="text-right">Will be saved</th>
            </tr>
          </thead>
          <tbody className="divide-y border-y">
            {changed.map((line) => {
              const before = shown?.lines[line.lineNo - 1]
              return (
                <tr key={line.lineNo} className="[&>td]:py-1.5">
                  <td>{descriptions[line.lineNo - 1] ?? `Line ${line.lineNo}`}</td>
                  <td className="text-right tabular-nums">
                    {shownMoney(before?.total)}
                    {before && <span className="block text-xs text-muted-foreground">VAT {fromCents(before.vatRate)}%</span>}
                  </td>
                  <td className="text-right tabular-nums">
                    {format.money(line.lineTotal)}
                    <span className="block text-xs text-muted-foreground">VAT {line.taxRate}%</span>
                  </td>
                </tr>
              )
            })}
            <tr className="font-semibold [&>td]:py-1.5">
              <td>Total</td>
              <td className="text-right tabular-nums">{shownMoney(shown?.grandTotal)}</td>
              <td className="text-right tabular-nums">{format.money(figures.grandTotal)}</td>
            </tr>
          </tbody>
        </table>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            Back to the form
          </Button>
          <Button type="button" variant="positive" disabled={pending} onClick={onSave}>
            Save with these figures
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

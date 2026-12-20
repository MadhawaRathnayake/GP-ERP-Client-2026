import { useFormat } from "@/app/settings"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { DocumentAmounts } from "./documentAmounts"
import { fromCents, toCents } from "./preview"
import type { ServerFigures } from "./totalsCheck"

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

import { useFormat } from "@/app/settings"
import { fromCents, type Preview } from "./preview"

// A document form's totals box: subtotal, discount, VAT and total from the preview ("—" while a line can't be worked
// out). A preview only; the saved document's totals come from the server.
export function TotalsSummary({ preview }: { preview: Preview | null }) {
  const format = useFormat()

  const rates = new Set(preview?.lines.map((line) => line.vatRate))

  const onlyRate = rates.size === 1 ? [...rates][0] : undefined

  const rows: [string, bigint | undefined][] = [
    ["Subtotal", preview?.subtotal],
    ["Discount", preview ? -preview.discount : undefined],
    [onlyRate === undefined ? "VAT" : `VAT (${fromCents(onlyRate)}%)`, preview?.vat],
  ]

  // "|| 0" keeps a zero discount from showing as -0.00.
  const money = (cents: bigint | undefined) => (cents === undefined ? "—" : format.money(fromCents(cents) || 0))

  return (
    <dl className="mt-4 ml-auto grid w-full max-w-xs grid-cols-[1fr_auto] gap-x-8 gap-y-1.5 text-right text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{label}</dt>
          <dd className="tabular-nums">{money(value)}</dd>
        </div>
      ))}
      <dt className="border-t pt-2 font-semibold uppercase">Total</dt>
      <dd className="border-t pt-2 font-semibold tabular-nums">{money(preview?.grandTotal)}</dd>
    </dl>
  )
}

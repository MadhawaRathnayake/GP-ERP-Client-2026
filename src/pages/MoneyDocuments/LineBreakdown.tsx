import { useFormat } from "@/app/settings"

// One line's figures in a row of small text: discount first, then VAT on what's left (the server's order). Under each
// line of a document form (a preview) and of a saved document (the server's figures).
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
    <p className="flex flex-wrap justify-end gap-x-4 gap-y-1 text-right text-xs text-muted-foreground">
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

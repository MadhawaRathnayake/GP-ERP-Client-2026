import { cn } from "@/lib/utils"

// A clear glass card, so the colour pill behind it shows through (the owner's choice, like the forms' glass card).
const glassCardClass =
  "relative rounded-xl border border-foreground/10 bg-card/55 p-4 shadow-[0_-1px_2px_rgb(0_0_0/0.02),0_4px_8px_-3px_rgb(0_0_0/0.11)] inset-shadow-sm inset-shadow-white/70 backdrop-blur-md dark:border-white/10 dark:bg-card/50 dark:shadow-[0_-1px_2px_rgb(0_0_0/0.12),0_4px_8px_-3px_rgb(0_0_0/0.4)] dark:inset-shadow-white/10"
const backPillClass = "absolute top-1/2 -left-1 h-10 w-3 -translate-y-1/2 rounded-full"

interface ReportTotalsProps {
  totals: { label: string; value: string; pill: string }[]
}

export function ReportTotals({ totals }: ReportTotalsProps) {
  return (
    <div className="flex flex-wrap gap-3">
      {totals.map((total) => (
        <div key={total.label} className="relative flex-auto">
          <div aria-hidden className={cn(backPillClass, total.pill)} />
          <div className={glassCardClass}>
            <div className="text-sm whitespace-nowrap text-muted-foreground">{total.label}</div>
            <div className="mt-1 text-xl font-semibold whitespace-nowrap tabular-nums">{total.value}</div>
          </div>
        </div>
      ))}
    </div>
  )
}

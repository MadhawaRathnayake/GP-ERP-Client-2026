import { CheckIcon, XIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { statusLabels, type InvoiceStatus, type InvoiceSummary } from "./types"

// Where an invoice sits on the Draft → Prepared → Finalized line, and its colours. A cancelled invoice stops in red at the step it
// had reached.
function progressOf({ status }: Pick<InvoiceSummary, "status">) {
  switch (status) {
    case "finalized":
      return { reached: 2, stopped: false, fill: "bg-status-done", text: "text-status-done", ring: "ring-status-done/25" }
    case "prepared":
      return { reached: 1, stopped: false, fill: "bg-status-confirmed", text: "text-status-confirmed", ring: "ring-status-confirmed/25" }
    case "cancelledAfterFinalized":
      return { reached: 2, stopped: true, fill: "bg-destructive", text: "text-destructive", ring: "ring-destructive/25" }
    case "cancelledAfterPrepared":
      return { reached: 1, stopped: true, fill: "bg-destructive", text: "text-destructive", ring: "ring-destructive/25" }
    case "cancelled":
      return { reached: 0, stopped: true, fill: "bg-destructive", text: "text-destructive", ring: "ring-destructive/25" }
    default:
      return { reached: 0, stopped: false, fill: "bg-status-open", text: "text-status-open", ring: "ring-status-open/25" }
  }
}

const statusColours: Record<InvoiceStatus, string> = {
  draft: "text-status-open",
  prepared: "text-status-confirmed",
  paymentConfirmed: "text-status-confirmed",
  creditConfirmed: "text-status-confirmed",
  finalized: "text-status-done",
  cancelled: "text-destructive",
  cancelledAfterPrepared: "text-destructive",
  cancelledAfterFinalized: "text-destructive",
}

const progressSteps = ["Draft", "Prepared", "Finalized"]

export function InvoiceStatusLabel({ invoice }: { invoice: Pick<InvoiceSummary, "status"> }) {
  return <span className={cn("font-medium", statusColours[invoice.status])}>{statusLabels[invoice.status]}</span>
}

// Milestone bar for an invoice's status, like QuotationProgress. compact = one line for the list; otherwise step names
// and the status below.
export function InvoiceProgress({
  invoice,
  compact = false,
}: {
  invoice: Pick<InvoiceSummary, "status">
  compact?: boolean
}) {
  const { reached, stopped, fill, text, ring } = progressOf(invoice)

  const label = statusLabels[invoice.status]

  const pending = stopped ? "bg-destructive/25" : "bg-muted-foreground/25"

  const bar = (
    <div className={cn("flex items-center", compact ? "w-16 shrink-0" : "w-full")} aria-hidden>
      {progressSteps.map((step, index) => (
        <div key={step} className={cn("flex items-center", index > 0 && "flex-1")}>
          {index > 0 && (
            <div className={cn("flex-1 rounded-full", compact ? "h-0.5" : "h-1", index <= reached ? fill : pending)} />
          )}
          <div
            className={cn(
              "flex shrink-0 items-center justify-center rounded-full text-background",
              compact ? "size-2.5" : "size-5",
              index <= reached ? fill : pending,
              index === reached && !compact && `ring-4 ${ring}`,
            )}
          >
            {!compact &&
              index <= reached &&
              (stopped && index === reached ? <XIcon className="size-3" /> : <CheckIcon className="size-3" />)}
          </div>
        </div>
      ))}
    </div>
  )

  if (compact) {
    return (
      <span className="flex items-center gap-3" title={label}>
        {bar}
        <span className={cn("font-medium", text)}>{label}</span>
      </span>
    )
  }

  return (
    <div className="space-y-2">
      {bar}
      <div className="flex justify-between text-sm text-muted-foreground">
        {progressSteps.map((step) => (
          <span key={step}>{step}</span>
        ))}
      </div>
      <p className="text-center text-sm">
        Status: <span className={cn("font-medium", text)}>{label}</span>
      </p>
    </div>
  )
}

import { CheckIcon, XIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { deliveryNoteStatusLabels, type DeliveryNoteStatus, type DeliveryNoteSummary } from "./types"

// Where a note sits on the Draft → Verified (item verifier added) → Issued (item issuer added) → Delivered (confirmed)
// line, and its colours. A cancelled note stops in red at the step it had reached. (An imported issued note may have
// names but no users.)
function progressOf({ status, itemVerifierId, itemIssuerId, deliveredAt }: ProgressNote) {
  const reached = status === "delivered" || deliveredAt ? 3 : status === "issued" || itemIssuerId ? 2 : itemVerifierId ? 1 : 0
  if (status === "cancelled") {
    return { reached, stopped: true, fill: "bg-destructive", text: "text-destructive", ring: "ring-destructive/25" }
  }
  if (reached === 3) {
    return { reached, stopped: false, fill: "bg-status-done", text: "text-status-done", ring: "ring-status-done/25" }
  }
  if (reached > 0) {
    return { reached, stopped: false, fill: "bg-status-confirmed", text: "text-status-confirmed", ring: "ring-status-confirmed/25" }
  }
  return { reached, stopped: false, fill: "bg-status-open", text: "text-status-open", ring: "ring-status-open/25" }
}

const statusColours: Record<DeliveryNoteStatus, string> = {
  draft: "text-status-open",
  issued: "text-status-confirmed",
  delivered: "text-status-done",
  cancelled: "text-destructive",
}

const progressSteps = ["Draft", "Verified", "Issued", "Delivered"]

type ProgressNote = Pick<DeliveryNoteSummary, "status" | "itemVerifierId" | "itemIssuerId" | "deliveredAt">

export function DeliveryNoteStatusLabel({ status }: { status: DeliveryNoteStatus }) {
  return <span className={cn("font-medium", statusColours[status])}>{deliveryNoteStatusLabels[status]}</span>
}

// Milestone bar for a note's status, like QuotationProgress. compact = one line for the list; otherwise step names and
// the status below.
export function DeliveryNoteProgress({ note, compact = false }: { note: ProgressNote; compact?: boolean }) {
  const { reached, stopped, fill, text, ring } = progressOf(note)

  // A draft with its verifier is waiting for the issuer.
  const label = note.status === "draft" && reached === 1 ? "Verified" : deliveryNoteStatusLabels[note.status]

  const pending = stopped ? "bg-destructive/25" : "bg-muted-foreground/25"

  const bar = (
    <div className={cn("flex items-center", compact ? "w-28 shrink-0" : "w-full")} aria-hidden>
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

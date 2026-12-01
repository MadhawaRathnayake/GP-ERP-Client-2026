import { CheckIcon, XIcon } from "lucide-react"

import { useFormat } from "@/app/settings"
import { cn } from "@/lib/utils"

// The steps of a record's whole life (an order from quotation to delivery, a requisition from approval to goods
// received). The server works out each step's state; these only draw it.
// - LifecycleBar: one record's steps with names, dates and people (a detail page).
// - LifecycleHeader + LifecycleTrack + LifecycleStage: the same in a table (an overview), one column per step of the
//   whole lifecycle, so the dots line up from row to row even when a record skips steps.

export type LifecycleStepState = "done" | "current" | "stopped" | "pending"

export interface LifecycleStep {
  key: string
  label: string
  state: LifecycleStepState
  // When and by whom it was reached, where that's recorded (shown by LifecycleBar and in each dot's tooltip).
  at?: string | null
  by?: string | null
}

// One step of the whole lifecycle: a table's step column.
export interface LifecycleSlot {
  key: string
  label: string
}

// Full class names, so Tailwind finds them. Red once stopped; teal when every step is done; blue while only the first
// is; green in between (the colours of the quotation and invoice bars).
const tones = {
  stopped: { fill: "bg-destructive", ring: "ring-destructive/25", text: "text-destructive", pending: "bg-destructive/20" },
  done: { fill: "bg-status-done", ring: "ring-status-done/25", text: "text-status-done", pending: "bg-muted-foreground/25" },
  open: { fill: "bg-status-open", ring: "ring-status-open/25", text: "text-status-open", pending: "bg-muted-foreground/25" },
  moving: {
    fill: "bg-status-confirmed",
    ring: "ring-status-confirmed/25",
    text: "text-status-confirmed",
    pending: "bg-muted-foreground/25",
  },
}

const stateWords: Record<LifecycleStepState, string> = { done: "done", current: "current step", stopped: "stopped here", pending: "not yet" }

// The width of one step column, the same in the header and every row so the names sit over the dots.
const slotClass = "min-w-16 flex-1 basis-0"

function toneOf(steps: LifecycleStep[]) {
  if (steps.some((step) => step.state === "stopped")) return tones.stopped
  if (steps.every((step) => step.state === "done")) return tones.done
  return steps.findIndex((step) => step.state === "current") <= 0 ? tones.open : tones.moving
}

const isReached = (step: LifecycleStep) => step.state !== "pending"

// One record's steps with their names, dates and people, and where it is in words.
export function LifecycleBar({ steps, label }: { steps: LifecycleStep[]; label: string }) {
  const format = useFormat()
  const tone = toneOf(steps)

  return (
    <div className="space-y-3">
      <ol className="flex min-w-0" aria-label="Progress">
        {steps.map((step, index) => (
          <li key={step.key} className="relative flex min-w-0 flex-1 flex-col items-center text-center">
            {/* The line from the previous step's dot to this one's, drawn behind the dots. */}
            {index > 0 && (
              <div
                aria-hidden
                className={cn(
                  "absolute top-3 right-1/2 -left-1/2 h-1 -translate-y-1/2 rounded-full",
                  isReached(step) ? tone.fill : tone.pending,
                )}
              />
            )}
            <span
              aria-hidden
              className={cn(
                "relative flex size-6 shrink-0 items-center justify-center rounded-full text-background",
                isReached(step) ? tone.fill : tone.pending,
                (step.state === "current" || step.state === "stopped") && `ring-4 ${tone.ring}`,
              )}
            >
              {step.state === "stopped" && <XIcon className="size-3.5" />}
              {(step.state === "done" || step.state === "current") && <CheckIcon className="size-3.5" />}
            </span>
            <span
              className={cn("mt-1.5 max-w-full truncate px-0.5 text-xs font-medium sm:text-sm", !isReached(step) && "text-muted-foreground")}
            >
              {step.label}
              <span className="sr-only">: {stateWords[step.state]}</span>
            </span>
            {isReached(step) && (step.at || step.by) && (
              <span className="hidden max-w-full px-0.5 text-[0.7rem] leading-tight text-muted-foreground sm:block">
                {step.at && <span className="block truncate">{format.date(step.at)}</span>}
                {step.by && <span className="block truncate">{step.by}</span>}
              </span>
            )}
          </li>
        ))}
      </ol>
      <p className="text-center text-sm">
        Status: <span className={cn("font-medium", tone.text)}>{label}</span>
      </p>
    </div>
  )
}

// The step names over a table's progress column.
export function LifecycleHeader({ slots }: { slots: LifecycleSlot[] }) {
  return (
    <div className="flex">
      {slots.map((slot) => (
        <span
          key={slot.key}
          className={cn(slotClass, "px-0.5 text-center text-[0.7rem] leading-tight font-medium whitespace-normal text-muted-foreground")}
        >
          {slot.label}
        </span>
      ))}
    </div>
  )
}

// One record's dots in a table row, each under its step's name. A step the record skips (an international
// requisition has no purchase order) is left blank, or crossed by the line when it's between two steps it has.
export function LifecycleTrack({ steps, slots }: { steps: LifecycleStep[]; slots: LifecycleSlot[] }) {
  const format = useFormat()
  const tone = toneOf(steps)
  const stepAt = slots.map((slot) => steps.find((step) => step.key === slot.key))
  const first = stepAt.findIndex(Boolean)
  const last = stepAt.findLastIndex(Boolean)

  return (
    <ol className="flex" aria-label="Progress">
      {slots.map((slot, index) => {
        const step = stepAt[index]
        // The line into this slot takes the colour of the next step the record has (this one, if it has it).
        const next = stepAt.slice(index).find(Boolean)
        return (
          <li
            key={slot.key}
            className={cn(slotClass, "relative flex h-3 justify-center")}
            title={step && [slot.label, step.at && format.dateTime(step.at), step.by].filter(Boolean).join(" · ")}
          >
            {index > first && index <= last && next && (
              <div
                aria-hidden
                className={cn(
                  "absolute top-1/2 right-1/2 -left-1/2 h-0.5 -translate-y-1/2 rounded-full",
                  isReached(next) ? tone.fill : tone.pending,
                )}
              />
            )}
            {step && (
              <span
                className={cn(
                  "relative size-3 rounded-full",
                  isReached(step) ? tone.fill : tone.pending,
                  (step.state === "current" || step.state === "stopped") && `ring-2 ${tone.ring}`,
                )}
              >
                <span className="sr-only">
                  {slot.label}: {stateWords[step.state]}
                </span>
              </span>
            )}
          </li>
        )
      })}
    </ol>
  )
}

// Where the record is, in words, in the colour of its dots.
export function LifecycleStage({ steps, label }: { steps: LifecycleStep[]; label: string }) {
  return <span className={cn("font-medium", toneOf(steps).text)}>{label}</span>
}

import { CheckIcon, XIcon } from "lucide-react"
import { Tooltip } from "radix-ui"

import { useFormat } from "@/app/settings"
import { cn } from "@/lib/utils"

// The steps of a record's whole life (an order from quotation to delivery, a requisition from approval to goods
// received). The server works out each step's state; these only draw it.
// - LifecycleBar: one record's steps with names, dates and people (a detail page).
// - LifecycleTrack + LifecycleStage: the same in a table (an overview): a short bar, one segment per step of the whole
//   lifecycle (so they line up from row to row even when a record skips steps), each showing its details on hover.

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

const stateNames: Record<LifecycleStepState, string> = { done: "Done", current: "Current step", stopped: "Stopped here", pending: "Not yet" }

// One record's steps in a table row: a segment per step of the whole lifecycle. Green when done (teal once every step
// is), blue for the current one, red where it stopped, grey still to come. A step the record skips (an international
// requisition has no purchase order) shows as a faint grey segment, so the bar stays whole. Hovering a segment shows its name, date and person.
export function LifecycleTrack({ steps, slots }: { steps: LifecycleStep[]; slots: LifecycleSlot[] }) {
  const format = useFormat()
  const allDone = steps.every((step) => step.state === "done")

  return (
    <Tooltip.Provider delayDuration={100} skipDelayDuration={0}>
      <ol className="flex w-40 gap-1" aria-label="Progress">
        {slots.map((slot) => {
          const step = steps.find((candidate) => candidate.key === slot.key)
          if (!step) {
            return (
              <Tooltip.Root key={slot.key}>
                <Tooltip.Trigger asChild>
                  <li className="flex flex-1 items-center py-2">
                    <span className="h-1.5 w-full rounded-full bg-muted-foreground/12" />
                    <span className="sr-only">{slot.label}: not part of this one</span>
                  </li>
                </Tooltip.Trigger>
                <Tooltip.Portal>
                  <Tooltip.Content
                    side="top"
                    sideOffset={4}
                    className="z-50 max-w-60 rounded-lg bg-foreground px-2.5 py-1.5 text-xs text-background shadow-md motion-safe:animate-in motion-safe:fade-in-0"
                  >
                    <div className="font-semibold">{slot.label}</div>
                    <div className="opacity-80">Not part of this one</div>
                    <Tooltip.Arrow className="fill-foreground" />
                  </Tooltip.Content>
                </Tooltip.Portal>
              </Tooltip.Root>
            )
          }
          return (
            <Tooltip.Root key={slot.key}>
              <Tooltip.Trigger asChild>
                {/* Taller than the segment, so it's easy to point at. */}
                <li className="flex flex-1 items-center py-2">
                  <span
                    className={cn(
                      "h-1.5 w-full rounded-full",
                      step.state === "done" && (allDone ? "bg-status-done" : "bg-status-confirmed"),
                      step.state === "current" && "bg-status-open",
                      step.state === "stopped" && "bg-destructive",
                      step.state === "pending" && "bg-muted-foreground/20",
                    )}
                  />
                  <span className="sr-only">
                    {slot.label}: {stateWords[step.state]}
                  </span>
                </li>
              </Tooltip.Trigger>
              <Tooltip.Portal>
                <Tooltip.Content
                  side="top"
                  sideOffset={4}
                  className="z-50 max-w-60 rounded-lg bg-foreground px-2.5 py-1.5 text-xs text-background shadow-md motion-safe:animate-in motion-safe:fade-in-0"
                >
                  <div className="font-semibold">{slot.label}</div>
                  <div className="opacity-80">{stateNames[step.state]}</div>
                  {isReached(step) && step.at && <div className="opacity-80">{format.dateTime(step.at)}</div>}
                  {isReached(step) && step.by && <div className="opacity-80">{step.by}</div>}
                  <Tooltip.Arrow className="fill-foreground" />
                </Tooltip.Content>
              </Tooltip.Portal>
            </Tooltip.Root>
          )
        })}
      </ol>
    </Tooltip.Provider>
  )
}

// Where the record is, in words, in the colour of its dots.
export function LifecycleStage({ steps, label }: { steps: LifecycleStep[]; label: string }) {
  return <span className={cn("font-medium", toneOf(steps).text)}>{label}</span>
}

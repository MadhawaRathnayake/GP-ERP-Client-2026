import { useEffect, useState } from "react"

import { loadingQuotes } from "@/lib/loadingQuotes"
import { cn } from "@/lib/utils"

// Matches delay-400 below: how long a wait stays invisible.
const INVISIBLE_MS = 400
// One wait often follows another: a form's master data (app/RequireMasterData.tsx), then the form's own record. A
// loader that starts less than this long after the last one went away carries on from it: the same quote, and already
// visible if the last one was.
const CARRY_ON_MS = 300
let last: { quote: string; waitingSince: number; goneAt: number } | undefined

function startLoader() {
  const now = Date.now()
  if (last && now - last.goneAt < CARRY_ON_MS) {
    return { quote: last.quote, waitingSince: last.waitingSince, visible: now - last.waitingSince >= INVISIBLE_MS }
  }
  return { quote: loadingQuotes[Math.floor(Math.random() * loadingQuotes.length)], waitingSince: now, visible: false }
}

// Shown in place of a page while it waits: its code downloading, its master data, its record. A new wait stays
// invisible for the first 400 ms (CSS only, no timer), so a quick load shows nothing; after that three dots pulse above
// a quote (lib/loadingQuotes.ts). Animates opacity only, so it costs next to nothing.
export function PageLoader({ className }: { className?: string }) {
  // Picked once, so the quote doesn't change while it waits.
  const [{ quote, waitingSince, visible }] = useState(startLoader)
  useEffect(
    () => () => {
      last = { quote, waitingSince, goneAt: Date.now() }
    },
    [quote, waitingSince],
  )

  return (
    <div
      role="status"
      className={cn(
        "flex flex-col items-center gap-4 py-24 text-center",
        !visible && "animate-in fade-in fill-mode-both delay-400 duration-500",
        className,
      )}
    >
      <div className="flex gap-1.5" aria-hidden>
        <span className="size-2 animate-pulse rounded-full bg-primary" />
        <span className="size-2 animate-pulse rounded-full bg-primary [animation-delay:150ms]" />
        <span className="size-2 animate-pulse rounded-full bg-primary [animation-delay:300ms]" />
      </div>
      <p className="max-w-md text-sm text-muted-foreground italic">{quote}</p>
    </div>
  )
}

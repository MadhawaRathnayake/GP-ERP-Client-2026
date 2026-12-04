import { useState } from "react"

import { loadingQuotes } from "@/lib/loadingQuotes"

const randomQuote = () => loadingQuotes[Math.floor(Math.random() * loadingQuotes.length)]

// Shown in the page area while a page waits: its code downloading, or the master data a form needs
// (app/RequireMasterData.tsx). It stays invisible for the first 400 ms (CSS only, no timer), so a quick load shows
// nothing; after that three dots pulse above a quote. Animates opacity only, so it costs next to nothing.
export function PageLoader() {
  // Picked once, so the quote doesn't change while it waits.
  const [quote] = useState(randomQuote)

  return (
    <div
      role="status"
      className="flex flex-col items-center gap-4 py-24 text-center animate-in fade-in fill-mode-both delay-400 duration-500"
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

import { Loader2Icon } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { ProfileMenu } from "@/app/layout/ProfileMenu"
import { TopBarActionsSlot } from "@/components/TopBarActions"
import { cn } from "@/lib/utils"
import { useStockChanged } from "../liveStock"

export function TopBar() {
  const stockChanged = useStockChanged()
  // Clear over the top of the page card, so the scene band shows through; solid with a line once the page scrolls
  // under it. The card is the bar's scroll container (AppLayout).
  const header = useRef<HTMLElement>(null)
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const card = header.current?.parentElement
    if (!card) return
    const onScroll = () => setScrolled(card.scrollTop > 0)
    onScroll()
    card.addEventListener("scroll", onScroll, { passive: true })
    return () => card.removeEventListener("scroll", onScroll)
  }, [])

  return (
    <header
      ref={header}
      data-ui="topbar"
      className={cn(
        "sticky top-0 z-10 flex h-14 items-center gap-2 rounded-t-2xl border-b border-transparent px-6 transition-colors",
        scrolled && "border-border bg-background",
      )}
    >
      <TopBarActionsSlot />
      {stockChanged && (
        <span role="status" title="Stock updated" className="flex items-center">
          <Loader2Icon className="size-4 animate-spin text-muted-foreground" />
          <span className="sr-only">Stock updated</span>
        </span>
      )}
      <ProfileMenu />
    </header>
  )
}

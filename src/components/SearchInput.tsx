import { useEffect, useRef, useState } from "react"
import { useSearchParams } from "react-router-dom"

import { Input } from "@/components/ui/input"

// Search box bound to the `q` URL query param (`param` for a second search on the page, e.g. a picker's).
export function SearchInput({ placeholder = "Search…", param = "q" }: { placeholder?: string; param?: string }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const value = searchParams.get(param) ?? ""
  // While the box has focus it keeps its own text and the URL follows a moment later: showing the URL's value instead
  // would put the cursor back at the end on every key, so nobody could edit the middle of the text. Without focus it
  // follows the URL (the back button, a link to a search).
  const [text, setText] = useState(value)
  const [editing, setEditing] = useState(false)
  if (!editing && text !== value) setText(value)

  // Ctrl+K (⌘K on a Mac) jumps to the page's search box; only the main one (`q`), so a picker's box doesn't take it.
  const input = useRef<HTMLInputElement>(null)
  const shortcut = param === "q"
  useEffect(() => {
    if (!shortcut) return
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        input.current?.focus()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [shortcut])

  return (
    <div className="relative w-full max-w-110">
      <Input
        ref={input}
        type="search"
        placeholder={placeholder}
        aria-label="Search"
        // Frosted glass, so it sits well on the scene band at the top of the page.
        className="h-10 rounded-xl border-card bg-card/60 px-3 shadow-xs inset-shadow-[0_1px_0_var(--card)] md:text-sm dark:border-foreground/10 dark:bg-foreground/6 dark:inset-shadow-foreground/5"
        value={text}
        onFocus={() => setEditing(true)}
        onBlur={() => setEditing(false)}
        onChange={(event) => {
          const q = event.target.value
          setText(q)
          setSearchParams(
            (params) => {
              const next = new URLSearchParams(params)
              if (q) next.set(param, q)
              else next.delete(param)
              // New text searches the loaded list again; Advanced search runs only when asked (useAdvancedSearch).
              if (param === "q") next.delete("all")
              // The results change, so every grid on the page goes back to its first page (`page` or `<urlKey>.page`).
              for (const key of [...next.keys()]) {
                if (key === "page" || key.endsWith(".page")) next.delete(key)
              }
              return next
            },
            { replace: true },
          )
        }}
      />
      {shortcut && !text && (
        <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded-md border bg-card px-1.5 font-sans text-xs text-muted-foreground sm:block">
          Ctrl K
        </kbd>
      )}
    </div>
  )
}

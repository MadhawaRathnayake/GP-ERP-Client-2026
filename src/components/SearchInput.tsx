import { SearchIcon } from "lucide-react"
import { useState } from "react"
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

  return (
    <div className="relative w-64">
      <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        placeholder={placeholder}
        aria-label="Search"
        className="pl-8"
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
    </div>
  )
}

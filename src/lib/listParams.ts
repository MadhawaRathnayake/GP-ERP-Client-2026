import { useCallback, useEffect, useState } from "react"
import { useSearchParams } from "react-router-dom"

import { useMe } from "@/app/auth"

// What a list keeps in the URL, so a view can be shared and the back button restores it: ?q= (set by <SearchInput />),
// ?page= and ?size=, and a page's own filters. DataGrid pages in the browser; a list searched and paged on the server
// (<PagedList />) reads the same params with useListParams().

const DEFAULT_LIMIT = 25
export const pageSizes = [DEFAULT_LIMIT, 50, 100]

// Typing sends one request when the user pauses, not one per key.
export const SEARCH_DELAY_MS = 300

// The server searches only from 3 characters: shorter text matches nearly everything and can't use its indexes. In
// Advanced search every word must match and shorter words are left out, so it needs at least one such word.
export const MIN_SERVER_SEARCH = 3
const hasSearchWord = (text: string) => text.split(/\s+/).some((word) => word.length >= MIN_SERVER_SEARCH)

// How many matches Advanced search brings (?max=, picked from its ✎ menu). The server allows up to 1,000.
export const searchLimits = [250, 500, 1000]

// The start of a document list's window, "YYYY-MM-DD": 3 months ago. The list holds the documents made since then,
// plus older ones still open (the server's `since`). Worked out once per session, like the list itself.
const windowStart = new Date()
windowStart.setMonth(windowStart.getMonth() - 3)
export const listSince = windowStart.toISOString().slice(0, 10)

// Whether a document a list doesn't hold yet belongs in its window. createdAt is an ISO time, so text order is time order.
export const madeSinceWindow = (row: { createdAt: string }) => row.createdAt >= listSince

export interface ListParams {
  // The search text, trimmed, once the user has stopped typing.
  search: string
  // 1-based.
  page: number
  limit: number
  setPage(page: number): void
  setLimit(limit: number): void
  // A page's own filter, e.g. ?sort=invoice: one of `choices` (an object keyed by the allowed values, such as a labels
  // record), else `fallback`, so a mistyped link still works. Setting one goes back to the first page; setting the
  // fallback removes it from the URL.
  choice<K extends string>(name: string, choices: Record<K, unknown>, fallback: K): K
  set(name: string, value: string | undefined): void
}

export function useListParams(defaultLimit = DEFAULT_LIMIT): ListParams {
  const [searchParams, setSearchParams] = useSearchParams()
  const search = useDebounced((searchParams.get("q") ?? "").trim(), SEARCH_DELAY_MS)
  const sizeParam = Number(searchParams.get("size"))
  const limit = pageSizes.includes(sizeParam) ? sizeParam : defaultLimit
  const page = Math.max(Number.parseInt(searchParams.get("page") ?? "1", 10) || 1, 1)

  const update = (changes: Record<string, string | undefined>) => {
    setSearchParams(
      (params) => {
        const next = new URLSearchParams(params)
        for (const [name, value] of Object.entries(changes)) {
          if (value) next.set(name, value)
          else next.delete(name)
        }
        return next
      },
      { replace: true },
    )
  }

  return {
    search,
    page,
    limit,
    setPage: (next) => update({ page: next > 1 ? String(next) : undefined }),
    setLimit: (next) => update({ size: next !== defaultLimit ? String(next) : undefined, page: undefined }),
    choice: <K extends string>(name: string, choices: Record<K, unknown>, fallback: K) => {
      const value = searchParams.get(name)
      return value !== null && Object.hasOwn(choices, value) ? (value as K) : fallback
    },
    set: (name, value) => update({ [name]: value, page: undefined }),
  }
}

export interface AdvancedSearch {
  active: boolean
  // The text to send, "" while off (the search query stays disabled).
  query: string
  // The button shows once there is a word to search for.
  canStart: boolean
  // How many matches to bring, one of searchLimits.
  limit: number
  start(): void
  stop(): void
  setLimit(limit: number): void
}

// Advanced search on a document list: the search box's text (`?q=`) sent to the server over every record, of any age,
// while `?all=1`. Typing a new search turns it off (<SearchInput />), so the instant search runs on the list again.
export function useAdvancedSearch(): AdvancedSearch {
  const [searchParams, setSearchParams] = useSearchParams()
  const text = (searchParams.get("q") ?? "").trim()
  const active = searchParams.get("all") === "1" && hasSearchWord(text)
  const maxParam = Number(searchParams.get("max"))
  const limit = searchLimits.includes(maxParam) ? maxParam : searchLimits[0]

  const update = (changes: Record<string, string | undefined>) =>
    setSearchParams(
      (params) => {
        const next = new URLSearchParams(params)
        for (const [name, value] of Object.entries(changes)) {
          if (value) next.set(name, value)
          else next.delete(name)
        }
        next.delete("page")
        return next
      },
      { replace: true },
    )

  return {
    active,
    query: active ? text : "",
    canStart: !active && hasSearchWord(text),
    limit,
    start: () => update({ all: "1" }),
    stop: () => update({ all: undefined }),
    setLimit: (next) => update({ max: next !== searchLimits[0] ? String(next) : undefined }),
  }
}

export interface BranchFilter {
  // The filter's Select value: "mine" (the default), "all", or one branch's id as text.
  value: string
  // The branch whose documents to show; undefined = every branch.
  branchId: number | undefined
  // Whether a loaded document belongs in the list (DataGrid's rowFilter). Stable while the choice stays the same.
  matches(row: { branchId: number }): boolean
  set(value: string): void
}

// The branch filter of a document list or overview, in ?branch= ("all" or a branch id; left out = the user's own
// branch). Lists open on the user's own branch, but everyone may see every branch: a convenience, not a permission.
export function useBranchFilter(): BranchFilter {
  const [searchParams, setSearchParams] = useSearchParams()
  const me = useMe().data
  const param = searchParams.get("branch")
  const chosenId = Number(param)
  const value = param === "all" || (Number.isInteger(chosenId) && chosenId > 0) ? (param as string) : "mine"
  const branchId = value === "all" ? undefined : value === "mine" ? me?.branch.id : chosenId
  const matches = useCallback((row: { branchId: number }) => branchId === undefined || row.branchId === branchId, [branchId])

  return {
    value,
    branchId,
    matches,
    set: (next) =>
      setSearchParams(
        (params) => {
          const changed = new URLSearchParams(params)
          if (next === "mine") changed.delete("branch")
          else changed.set("branch", next)
          changed.delete("page")
          return changed
        },
        { replace: true },
      ),
  }
}

// The value once it has stopped changing for `delayMs`. Starts with the value itself, so a shared link searches at once.
export function useDebounced<T>(value: T, delayMs: number) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])
  return settled
}

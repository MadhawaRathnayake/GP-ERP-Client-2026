import { ChevronLeftIcon, ChevronRightIcon, ChevronsLeftIcon, ChevronsRightIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { pageSizes } from "@/lib/listParams"

interface PaginationProps {
  // 1-based.
  page: number
  pageSize: number
  // Rows that match, on every page.
  total: number
  // Plural name used in the summary, e.g. "orders".
  label: string
  // Said after the summary in brackets, e.g. "filtered from 1,204".
  note?: string
  onPageChange: (page: number) => void
  onPageSizeChange: (pageSize: number) => void
}

// The footer of a list (DataGrid, PagedList): which rows are shown, rows per page, and page buttons. The page buttons
// appear only when there is more than one page's worth at the smallest size.
export function Pagination({ page, pageSize, total, label, note, onPageChange, onPageSizeChange }: PaginationProps) {
  const pageCount = Math.max(Math.ceil(total / pageSize), 1)
  // A shared link to a page that no longer exists (the list got shorter).
  if (page > pageCount) {
    return (
      <Button variant="outline" size="sm" onClick={() => onPageChange(1)}>
        Go to the first page
      </Button>
    )
  }

  const from = Math.min((page - 1) * pageSize + 1, total)
  const to = Math.min(page * pageSize, total)
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
      <span>
        {from.toLocaleString()}–{to.toLocaleString()} of {total.toLocaleString()} {label}
        {note && ` (${note})`}
      </span>
      {total > pageSizes[0] && (
        <div className="flex flex-wrap items-center gap-2">
          <span>Rows per page</span>
          <Select value={String(pageSize)} onValueChange={(value) => onPageSizeChange(Number(value))}>
            <SelectTrigger size="sm" aria-label="Rows per page">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {pageSizes.map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span>
            Page {page} of {pageCount}
          </span>
          <Button variant="outline" size="icon-sm" aria-label="First page" onClick={() => onPageChange(1)} disabled={page <= 1}>
            <ChevronsLeftIcon />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Previous page"
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
          >
            <ChevronLeftIcon />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Next page"
            onClick={() => onPageChange(page + 1)}
            disabled={page >= pageCount}
          >
            <ChevronRightIcon />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Last page"
            onClick={() => onPageChange(pageCount)}
            disabled={page >= pageCount}
          >
            <ChevronsRightIcon />
          </Button>
        </div>
      )}
    </nav>
  )
}

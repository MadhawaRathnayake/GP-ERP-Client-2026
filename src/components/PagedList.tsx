import type { ReactNode } from "react"
import { useNavigate } from "react-router-dom"

import { PageLoader } from "@/components/PageLoader"
import { Pagination } from "@/components/Pagination"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { ListParams } from "@/lib/listParams"
import { cn } from "@/lib/utils"

export interface PagedColumn<T> {
  id: string
  header: ReactNode
  cell: (row: T) => ReactNode
  // Classes for the column's header and its cells (alignment, width), e.g. "text-right".
  className?: string
}

interface PagedListProps<T> {
  // A TanStack Query result for one page from the server ({ data, total }), kept while the next page loads
  // (`placeholderData: keepPreviousData`).
  query: {
    data: { data: T[]; total: number } | undefined
    isPending: boolean
    isPlaceholderData: boolean
    error: Error | null
  }
  // The page's useListParams(): page, page size and search, all in the URL.
  params: ListParams
  columns: PagedColumn<T>[]
  // Plural name used in messages, e.g. "orders".
  label: string
  // True when a filter other than the search narrows the list, for the empty message.
  filtered?: boolean
  getKey: (row: T) => string | number
  // Clicking a row opens this URL. Put a real link in the row too (e.g. on its number), for the keyboard.
  rowHref?: (row: T) => string
}

// A table searched, sorted and paged on the server, for lists too big to load whole (DataGrid is the table for lists
// loaded whole, and looks the same). Sorting and filters are the page's own controls, sent with the query.
export function PagedList<T>({ query, params, columns, label, filtered, getKey, rowHref }: PagedListProps<T>) {
  const navigate = useNavigate()

  if (query.isPending) return <PageLoader />
  if (query.error) {
    return (
      <p className="text-sm text-destructive">
        Could not load {label}: {query.error.message}
      </p>
    )
  }

  const { data: rows, total } = query.data ?? { data: [], total: 0 }
  if (total === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {params.search
          ? `No ${label} match "${params.search}".`
          : filtered
            ? `No ${label} match these filters.`
            : `No ${label} yet.`}
      </p>
    )
  }

  return (
    <div className="space-y-4">
      {/* Dimmed while the next page or search loads; the old rows stay until it arrives. */}
      <div className="overflow-hidden rounded-xl border bg-card">
        <Table className={cn("transition-opacity", query.isPlaceholderData && "opacity-60")} aria-busy={query.isPlaceholderData}>
          <TableHeader className="bg-muted/50">
            <TableRow>
              {columns.map((column) => (
                <TableHead key={column.id} className={column.className}>
                  {column.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow
                key={getKey(row)}
                className={cn(rowHref && "cursor-pointer")}
                onClick={
                  rowHref &&
                  ((event) => {
                    // Links and buttons inside the row handle their own clicks; so does selecting text.
                    if (event.target instanceof Element && event.target.closest("a, button")) return
                    if (window.getSelection()?.toString()) return
                    navigate(rowHref(row))
                  })
                }
              >
                {columns.map((column) => (
                  <TableCell key={column.id} className={column.className}>
                    {column.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Pagination
        page={params.page}
        pageSize={params.limit}
        total={total}
        label={label}
        onPageChange={params.setPage}
        onPageSizeChange={params.setLimit}
      />
    </div>
  )
}

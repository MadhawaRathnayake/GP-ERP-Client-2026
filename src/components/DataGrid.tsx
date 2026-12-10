import {
  columnFilteringFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  tableFeatures,
  useTable,
  type PaginationState,
  type RowData,
  type SortingState,
  type TableOptions,
  type Updater,
} from "@tanstack/react-table"
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from "lucide-react"
import { useDeferredValue, useMemo, type ReactNode } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"

import { PageLoader } from "@/components/PageLoader"
import { Pagination } from "@/components/Pagination"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { pageSizes, useAdvancedSearch } from "@/lib/listParams"
import { cn } from "@/lib/utils"

// The list is loaded once (a document list: its window); searching, sorting and paging all run in the browser on every
// row. With `found`, Advanced search shows the server's matches over every record instead.
// The sort functions are the ones the `auto` sort picks from for text, numbers and dates.
const gridFeatures = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  rowSortingFeature,
  rowPaginationFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic, datetime: sortFn_datetime, text: sortFn_text },
})

// Pages build columns with `createColumnHelper<GridFeatures, Row>()`.
export type GridFeatures = typeof gridFeatures

const noRows: never[] = []

interface DataGridProps<T extends RowData> {
  columns: TableOptions<GridFeatures, T>["columns"]
  // A TanStack Query result for the full list (e.g. `useProducts()`).
  query: { data: T[] | undefined; isPending: boolean; error: Error | null }
  // Plural name used in messages, e.g. "products".
  label: string
  // Clicking a row opens this URL.
  rowHref?: (row: T) => string
  // Buttons shown in an "Actions" column at the end of each row.
  rowActions?: (row: T) => ReactNode
  getRowId?: (row: T) => string
  // Prefixes the URL params (`<urlKey>.page`, …) when a page shows more than one grid.
  urlKey?: string
  defaultPageSize?: number
  // The URL param it searches with; "q" (the page's <SearchInput />) unless the grid has its own search box.
  searchParam?: string
  // A document list's Advanced search (useAdvancedSearch): the server's newest matches over every record and how many
  // there are. Shown in place of the list while it's on.
  found?: { data?: { data: T[]; total: number }; isPending: boolean; error: Error | null }
  // Keeps only the loaded rows it accepts (a document list's branch filter). Advanced search isn't filtered: it looks
  // for a number or name wherever it is.
  rowFilter?: (row: T) => boolean
}

// Searches with the `?q=` URL param (set it with <SearchInput />) and keeps page, page size and sort in the URL.
// Every accessor column is sortable from its header and searchable; display columns are neither.
export function DataGrid<T extends RowData>({
  columns,
  query,
  label,
  rowHref,
  rowActions,
  getRowId,
  urlKey,
  defaultPageSize = 25,
  searchParam = "q",
  found,
  rowFilter,
}: DataGridProps<T>) {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const advanced = useAdvancedSearch()
  const param = (name: string) => (urlKey ? `${urlKey}.${name}` : name)
  // The server has already matched the text, so the grid doesn't filter its results again.
  const serverResults = found && advanced.active ? found : undefined

  // Deferred so typing stays responsive while thousands of rows are filtered.
  const typed = useDeferredValue((searchParams.get(searchParam) ?? "").trim())
  const search = serverResults ? "" : typed
  const sortParam = searchParams.get(param("sort")) ?? ""
  const sizeParam = Number(searchParams.get(param("size")))
  const pageSize = pageSizes.includes(sizeParam) ? sizeParam : defaultPageSize
  const pageIndex = Math.max((Number.parseInt(searchParams.get(param("page")) ?? "1", 10) || 1) - 1, 0)

  const sorting = useMemo<SortingState>(
    () => (sortParam ? [{ id: sortParam.replace(/^-/, ""), desc: sortParam.startsWith("-") }] : []),
    [sortParam],
  )
  const pagination = useMemo<PaginationState>(() => ({ pageIndex, pageSize }), [pageIndex, pageSize])

  const setParams = (changes: Record<string, string | undefined>) => {
    setSearchParams(
      (params) => {
        const next = new URLSearchParams(params)
        for (const [name, value] of Object.entries(changes)) {
          if (value) next.set(param(name), value)
          else next.delete(param(name))
        }
        return next
      },
      { replace: true },
    )
  }

  const onSortingChange = (updater: Updater<SortingState>) => {
    const [sort] = typeof updater === "function" ? updater(sorting) : updater
    setParams({ sort: sort && `${sort.desc ? "-" : ""}${sort.id}`, page: undefined })
  }

  const onPaginationChange = (updater: Updater<PaginationState>) => {
    const next = typeof updater === "function" ? updater(pagination) : updater
    setParams({
      page: next.pageIndex > 0 ? String(next.pageIndex + 1) : undefined,
      size: next.pageSize !== defaultPageSize ? String(next.pageSize) : undefined,
    })
  }

  const loaded = query.data ?? noRows
  const shown = useMemo(() => (rowFilter ? loaded.filter(rowFilter) : loaded), [loaded, rowFilter])
  const data = serverResults ? (serverResults.data?.data ?? noRows) : shown
  // All state is owned by the URL, so the grid re-renders through its props and selects nothing from the store.
  const table = useTable(
    {
      features: gridFeatures,
      columns,
      data,
      getRowId,
      state: { globalFilter: search, sorting, pagination },
      onSortingChange,
      onPaginationChange,
      enableMultiSort: false,
      // Keep a shared ?page= link intact when the data finishes loading.
      autoResetPageIndex: false,
    },
    () => ({}),
  )

  if (serverResults) {
    const total = serverResults.data?.total ?? 0
    const bar = (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-primary/10 px-3 py-2 text-sm">
        <span>
          {serverResults.isPending ? (
            <>Searching all {label} for "{typed}"…</>
          ) : (
            <>
              All records: <span className="font-medium">{total.toLocaleString()}</span> found for "{typed}"
              {total > data.length &&
                ` · showing the newest ${data.length.toLocaleString()}: add another word to narrow it, or bring more with ✎ on Advanced search`}
            </>
          )}
        </span>
        <Button variant="link" size="sm" className="h-auto p-0" onClick={advanced.stop}>
          Back to recent {label}
        </Button>
      </div>
    )
    if (serverResults.isPending) return bar
    if (serverResults.error) {
      return (
        <div className="space-y-4">
          {bar}
          <p className="text-sm text-destructive">
            Could not search {label}: {serverResults.error.message}
          </p>
        </div>
      )
    }
    if (data.length === 0) return bar
    return (
      <div className="space-y-4">
        {bar}
        {renderTable()}
      </div>
    )
  }

  if (query.isPending) return <PageLoader />
  if (query.error) {
    return (
      <p className="text-sm text-destructive">
        Could not load {label}: {query.error.message}
      </p>
    )
  }
  if (loaded.length === 0) return <p className="text-sm text-muted-foreground">No {label} yet.</p>
  if (data.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No {found ? `recent ${label}` : label} for the chosen filter.
      </p>
    )
  }

  if (table.getFilteredRowModel().rows.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No {found ? `recent ${label}` : label} match "{search}".
        {advanced.canStart && found && " Use Advanced search to look through every record."}
      </p>
    )
  }

  return renderTable()

  function renderTable() {
    const matchCount = table.getFilteredRowModel().rows.length
    const rows = table.getRowModel().rows
    return (
      <div className="space-y-4">
        {/* Every table sits in a thin rounded frame with a tinted header row. */}
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table>
            <TableHeader className="bg-muted/50">
              {table.getHeaderGroups().map((group) => (
                <TableRow key={group.id}>
                  {group.headers.map((header) => {
                    const sorted = header.column.getIsSorted()
                    return (
                      <TableHead
                        key={header.id}
                        aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
                      >
                        {header.isPlaceholder ? null : header.column.getCanSort() ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="-ml-2.5"
                            onClick={header.column.getToggleSortingHandler()}
                          >
                            <table.FlexRender header={header} />
                            {sorted === "asc" ? (
                              <ArrowUpIcon />
                            ) : sorted === "desc" ? (
                              <ArrowDownIcon />
                            ) : (
                              <ArrowUpDownIcon className="text-muted-foreground" />
                            )}
                          </Button>
                        ) : (
                          <table.FlexRender header={header} />
                        )}
                      </TableHead>
                    )
                  })}
                  {rowActions && <TableHead>Actions</TableHead>}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow
                  key={row.id}
                  className={cn(rowHref && "cursor-pointer")}
                  onClick={
                    rowHref &&
                    ((event) => {
                      // Links, buttons and menus inside the row handle their own clicks.
                      if (event.target instanceof Element && event.target.closest("a, button, [role=menuitem]")) return
                      navigate(rowHref(row.original))
                    })
                  }
                >
                  {row.getAllCells().map((cell) => (
                    <TableCell key={cell.id}>
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  ))}
                  {rowActions && <TableCell>{rowActions(row.original)}</TableCell>}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <Pagination
          page={pageIndex + 1}
          pageSize={pageSize}
          total={matchCount}
          // A document list holds only its window ("of 1,318 recent invoices"); Advanced search's bar tells its own total.
          label={found && !serverResults ? `recent ${label}` : label}
          note={search ? `filtered from ${data.length.toLocaleString()}` : undefined}
          onPageChange={(page) => table.setPageIndex(page - 1)}
          onPageSizeChange={(size) => table.setPageSize(size)}
        />
      </div>
    )
  }
}

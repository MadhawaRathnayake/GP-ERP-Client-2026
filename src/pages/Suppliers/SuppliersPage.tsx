import { createColumnHelper } from "@tanstack/react-table"
import { PlusIcon } from "lucide-react"
import { useMemo } from "react"
import { Link, useSearchParams } from "react-router-dom"

import { useCan } from "@/app/auth"
import { DataGrid, type GridFeatures } from "@/components/DataGrid"
import { SearchInput } from "@/components/SearchInput"
import { TopBarActions } from "@/components/TopBarActions"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { countryName, useHomeCountry } from "@/app/countries"

import { useSuppliers } from "./api"
import type { SupplierRow } from "./types"

const columnHelper = createColumnHelper<GridFeatures, SupplierRow>()

const reach = (supplier: SupplierRow, homeCountry: string | undefined) => (supplier.country === homeCountry ? "local" : "international")

// A cell is outside the page's hooks, so it reads the company's country itself.
function Reach({ supplier }: { supplier: SupplierRow }) {
  return reach(supplier, useHomeCountry()) === "local" ? "Local" : "International"
}

// Each accessor column is searchable on the values it joins, so the search box finds a supplier by name, code, phone,
// email, city or country code.
const columns = columnHelper.columns([
  columnHelper.accessor("code", {
    header: "Code",
    cell: (info) => (
      <span className="inline-block w-20 rounded-md border bg-muted/50 py-1 text-center font-mono text-xs font-medium tabular-nums">
        {info.getValue()}
      </span>
    ),
  }),
  columnHelper.accessor("name", {
    header: "Supplier",
    cell: ({ row: { original: supplier } }) => (
      <div className="min-w-0">
        <Link to={`/suppliers/${supplier.id}`} className="font-medium hover:underline">
          {supplier.name}
        </Link>
        <div className="text-xs text-muted-foreground">
          <Reach supplier={supplier} />
        </div>
      </div>
    ),
  }),
  columnHelper.accessor((supplier) => `${supplier.phones.join(", ")} ${supplier.email ?? ""}`, {
    id: "contact",
    header: "Contact",
    cell: ({ row: { original: supplier } }) => (
      <div>
        <div className="tabular-nums">{supplier.phones.join(", ") || "No phone"}</div>
        <div className="text-xs text-muted-foreground">{supplier.email ?? "No email"}</div>
      </div>
    ),
  }),
  columnHelper.accessor((supplier) => supplier.city ?? "", {
    id: "city",
    header: "City",
    cell: (info) => info.getValue() || "—",
  }),
  columnHelper.accessor("country", { header: "Country", cell: (info) => countryName(info.getValue()) }),
])

const reaches = [
  { value: undefined, label: "All" },
  { value: "local", label: "Local" },
  { value: "international", label: "International" },
] as const

// The frosted look of the filter controls over the scene band.
const glass = "rounded-xl border border-foreground/10 bg-card/60 shadow-xs"

export function SuppliersPage() {
  const can = useCan()
  const suppliers = useSuppliers()
  const rows = suppliers.data
  const homeCountry = useHomeCountry()

  // The filters live in the URL, like the search, so a filtered list can be shared and survives going back.
  const [searchParams, setSearchParams] = useSearchParams()
  const where = searchParams.get("reach")
  const country = searchParams.get("country")
  // A changed filter changes the rows, so the grid goes back to its first page.
  const setFilter = (name: string, value: string | undefined) =>
    setSearchParams(
      (params) => {
        const next = new URLSearchParams(params)
        if (value) next.set(name, value)
        else next.delete(name)
        next.delete("page")
        return next
      },
      { replace: true },
    )

  const countries = useMemo(
    () =>
      [...new Set(rows?.map((supplier) => supplier.country))]
        .map((code) => ({ code, name: countryName(code) }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [rows],
  )
  const rowFilter = useMemo(
    () => (supplier: SupplierRow) => (!where || reach(supplier, homeCountry) === where) && (!country || supplier.country === country),
    [where, country, homeCountry],
  )
  // Each tab counts what it would show with the country filter applied.
  const reachCount = (value: string | undefined) =>
    rows?.filter((supplier) => (!value || reach(supplier, homeCountry) === value) && (!country || supplier.country === country)).length

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <TopBarActions>
        <SearchInput placeholder="Search name, code, phone, city…" />
      </TopBarActions>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Suppliers</h1>
          <p className="text-sm text-muted-foreground">
            Who you buy from. Open one for its contacts, requisitions and purchase orders.
          </p>
        </div>
        {can("SUPPLIERS.CREATE") && (
          <Button variant="strong" className="h-10 px-4" asChild>
            <Link to="/suppliers/create">
              <PlusIcon />
              New supplier
            </Link>
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <nav className={cn(glass, "flex gap-0.5 p-1")} aria-label="Local or international">
          {reaches.map((option) => (
            <button
              key={option.label}
              type="button"
              aria-current={(where ?? undefined) === option.value ? "page" : undefined}
              onClick={() => setFilter("reach", option.value)}
              className={cn(
                "flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm whitespace-nowrap transition-colors",
                (where ?? undefined) === option.value
                  ? "bg-card font-semibold text-foreground shadow-sm"
                  : "font-medium text-muted-foreground hover:text-foreground",
              )}
            >
              {option.label}
              <span className="text-xs font-normal text-muted-foreground tabular-nums">
                {reachCount(option.value)?.toLocaleString()}
              </span>
            </button>
          ))}
        </nav>

        <Select value={country ?? "all"} onValueChange={(value) => setFilter("country", value === "all" ? undefined : value)}>
          <SelectTrigger className={cn(glass, "h-10")} aria-label="Country">
            <span className="text-muted-foreground">Country:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            {countries.map((option) => (
              <SelectItem key={option.code} value={option.code}>
                {option.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <DataGrid
        columns={columns}
        query={suppliers}
        label="suppliers"
        getRowId={(supplier) => supplier.id}
        rowHref={(supplier) => `/suppliers/${supplier.id}`}
        rowFilter={rowFilter}
      />
    </div>
  )
}

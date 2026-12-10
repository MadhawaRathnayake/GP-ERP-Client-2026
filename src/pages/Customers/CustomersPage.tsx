import { createColumnHelper } from "@tanstack/react-table"
import { PlusIcon } from "lucide-react"
import { useMemo } from "react"
import { Link, useSearchParams } from "react-router-dom"

import { useCan } from "@/app/auth"
import { DataGrid, type GridFeatures } from "@/components/DataGrid"
import { SearchInput } from "@/components/SearchInput"
import { TopBarActions } from "@/components/TopBarActions"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"

import { useCustomers } from "./api"
import type { CustomerRow, CustomerType } from "./types"

const columnHelper = createColumnHelper<GridFeatures, CustomerRow>()

// Set by the system from invoices: active = invoiced in the last 6 months, dormant = nothing for over 18 months.
const activity = (customer: CustomerRow) => (customer.isDormant ? "Dormant" : customer.isActive ? "Active" : "Inactive")

// Each accessor column is searchable on the values it joins, so the search box finds a customer by name, code, phone,
// email, city or district.
const columns = columnHelper.columns([
  // The code is how staff find a customer, so it leads the row, as a badge.
  columnHelper.accessor("code", {
    header: "Code",
    cell: (info) => (
      <span className="inline-block w-20 rounded-md border bg-muted/50 py-1 text-center font-mono text-xs font-medium tabular-nums">
        {info.getValue()}
      </span>
    ),
  }),
  columnHelper.accessor("name", {
    header: "Customer",
    cell: ({ row: { original: customer } }) => (
      <div className="min-w-0">
        <Link to={`/customers/${customer.id}`} className="font-medium hover:underline">
          {customer.name}
        </Link>
        {customer.isCommissioned && <div className="text-xs text-chart-3">Commissioned</div>}
      </div>
    ),
  }),
  columnHelper.accessor("type", {
    header: "Type",
    cell: (info) => (
      <span className="rounded-full border px-2 py-0.5 text-xs font-medium text-muted-foreground">{info.getValue()}</span>
    ),
  }),
  columnHelper.accessor((customer) => `${customer.phones.join(", ")} ${customer.email ?? ""}`, {
    id: "contact",
    header: "Contact",
    cell: ({ row: { original: customer } }) => (
      <div>
        <div className="tabular-nums">{customer.phones.join(", ") || "No phone"}</div>
        <div className="text-xs text-muted-foreground">{customer.email ?? "No email"}</div>
      </div>
    ),
  }),
  columnHelper.accessor((customer) => `${customer.city ?? ""} ${customer.district ?? ""}`, {
    id: "location",
    header: "Location",
    cell: ({ row: { original: customer } }) => (
      <div>
        <div>{customer.city ?? "—"}</div>
        {customer.district && <div className="text-xs text-muted-foreground">{customer.district} district</div>}
      </div>
    ),
  }),
  columnHelper.accessor("totalInvoices", {
    header: "Invoices",
    cell: (info) => <span className="tabular-nums">{info.getValue().toLocaleString()}</span>,
  }),
  columnHelper.accessor(activity, {
    id: "status",
    header: "Status",
    cell: (info) => (
      <span className={cn("inline-flex items-center gap-1.5", info.getValue() !== "Active" && "text-muted-foreground")}>
        <span
          className={cn(
            "size-2 rounded-full",
            info.getValue() === "Active"
              ? "bg-status-confirmed"
              : info.getValue() === "Dormant"
                ? "bg-chart-3"
                : "bg-muted-foreground/50",
          )}
        />
        {info.getValue()}
      </span>
    ),
  }),
])

const types: { value: CustomerType | undefined; label: string }[] = [
  { value: undefined, label: "All" },
  { value: "B2B", label: "Business (B2B)" },
  { value: "B2C", label: "Individual (B2C)" },
]

// The frosted look of the filter controls over the scene band.
const glass = "rounded-xl border border-foreground/10 bg-card/60 shadow-xs"

export function CustomersPage() {
  const can = useCan()
  const customers = useCustomers()
  const rows = customers.data

  // The filters live in the URL, like the search, so a filtered list can be shared and survives going back.
  const [searchParams, setSearchParams] = useSearchParams()
  const type = searchParams.get("type") as CustomerType | null
  const status = searchParams.get("status")
  const district = searchParams.get("district")
  const commissioned = searchParams.get("commissioned") === "1"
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

  const districts = useMemo(
    () => [...new Set(rows?.map((customer) => customer.district).filter((name): name is string => !!name))].sort(),
    [rows],
  )
  // Everything but the type, so each type tab can count what it would show.
  const matchesOthers = useMemo(
    () => (customer: CustomerRow) =>
      (!status || activity(customer) === status) &&
      (!district || customer.district === district) &&
      (!commissioned || customer.isCommissioned),
    [status, district, commissioned],
  )
  const rowFilter = useMemo(
    () => (customer: CustomerRow) => (!type || customer.type === type) && matchesOthers(customer),
    [type, matchesOthers],
  )
  const typeCount = (value: CustomerType | undefined) =>
    rows?.filter((customer) => (!value || customer.type === value) && matchesOthers(customer)).length

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <TopBarActions>
        <SearchInput placeholder="Search name, code, phone, city…" />
      </TopBarActions>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Customers</h1>
          <p className="text-sm text-muted-foreground">
            Everyone you sell to. Open one for their contact details, quotations and invoices.
          </p>
        </div>
        {can("CUSTOMERS.CREATE") && (
          <Button variant="strong" className="h-10 px-4" asChild>
            <Link to="/customers/create">
              <PlusIcon />
              New customer
            </Link>
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <nav className={cn(glass, "flex gap-0.5 p-1")} aria-label="Customer type">
          {types.map((option) => (
            <button
              key={option.label}
              type="button"
              aria-current={(type ?? undefined) === option.value ? "page" : undefined}
              onClick={() => setFilter("type", option.value)}
              className={cn(
                "flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm whitespace-nowrap transition-colors",
                (type ?? undefined) === option.value
                  ? "bg-card font-semibold text-foreground shadow-sm"
                  : "font-medium text-muted-foreground hover:text-foreground",
              )}
            >
              {option.label}
              <span className="text-xs font-normal text-muted-foreground tabular-nums">
                {typeCount(option.value)?.toLocaleString()}
              </span>
            </button>
          ))}
        </nav>

        <Select value={status ?? "all"} onValueChange={(value) => setFilter("status", value === "all" ? undefined : value)}>
          <SelectTrigger className={cn(glass, "h-10")} aria-label="Status">
            <span className="text-muted-foreground">Status:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any</SelectItem>
            <SelectItem value="Active">Active</SelectItem>
            <SelectItem value="Inactive">Inactive</SelectItem>
            <SelectItem value="Dormant">Dormant</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={district ?? "all"}
          onValueChange={(value) => setFilter("district", value === "all" ? undefined : value)}
        >
          <SelectTrigger className={cn(glass, "h-10")} aria-label="District">
            <span className="text-muted-foreground">District:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            {districts.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Same frosted box on and off; only the tick changes. */}
        <label className={cn(glass, "flex h-10 cursor-pointer items-center gap-2 px-3 text-sm")}>
          <Checkbox
            checked={commissioned}
            onCheckedChange={(checked) => setFilter("commissioned", checked === true ? "1" : undefined)}
          />
          Commissioned only
        </label>
      </div>

      <DataGrid
        columns={columns}
        query={customers}
        label="customers"
        getRowId={(customer) => customer.id}
        rowHref={(customer) => `/customers/${customer.id}`}
        rowFilter={rowFilter}
      />
    </div>
  )
}

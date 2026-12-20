import { AlertTriangleIcon } from "lucide-react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { useCan } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { SearchInput } from "@/components/SearchInput"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { useWarehouses } from "@/pages/Admin/api"
import { useSerialItems, useStockCheck } from "./api"
import { serialItemStatusLabels, type SerialItemStatus } from "./types"

const ALL = "all"

// Find a unit by its serial, an accessory serial or its pallet. Searched on the server (there are too many units to
// load), showing the newest 50 matches.
export function SerialItemsPage() {
  const can = useCan()
  const format = useFormat()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const search = searchParams.get("q") ?? ""

  const productId = searchParams.get("productId") ?? undefined

  const status = (searchParams.get("status") as SerialItemStatus | null) ?? undefined

  const warehouseId = Number(searchParams.get("warehouse")) || undefined

  const items = useSerialItems({ search, productId, status, warehouseId })

  const warehouses = useWarehouses()

  const stockCheck = useStockCheck(can("SERIAL_ITEMS.VIEW"))

  const warehouseName = (id: number | null) =>
    id === null ? "—" : (warehouses.data?.find((warehouse) => warehouse.id === id)?.name ?? "…")

  const setParam = (key: string, value: string | undefined) =>
    setSearchParams(
      (params) => {
        const next = new URLSearchParams(params)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )

  return (
    <div className="space-y-4">
      <TopBarActions>
        {/* Hidden on phones: the search box and button need the room, and the sidebar names the page. */}
        <h1 className="mr-2 hidden text-2xl font-semibold tracking-tight sm:block">Serial numbers</h1>
        <SearchInput placeholder="Serial, accessory serial or pallet…" />
      </TopBarActions>
      {(stockCheck.data?.length ?? 0) > 0 && (
        <details className="rounded-md border p-3">
          <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium">
            {stockCheck.data!.some((row) => row.withoutSerial < 0) && <AlertTriangleIcon className="size-4 text-destructive" />}
            {stockCheck.data!.length} serial product(s) with stock that isn&apos;t all units with a serial number
          </summary>
          <Table className="mt-2">
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead className="text-right">Stock</TableHead>
                <TableHead className="text-right">Committed</TableHead>
                <TableHead className="text-right">Units in stock</TableHead>
                <TableHead className="text-right">Without a serial</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stockCheck.data!.map((row) => (
                <TableRow key={row.productId}>
                  <TableCell>
                    <Link to={`/products/${row.productId}`} className="underline underline-offset-4">
                      {row.sku}
                    </Link>{" "}
                    <span className="text-muted-foreground">{row.title}</span>
                  </TableCell>
                  <TableCell className="text-right">{row.stock}</TableCell>
                  <TableCell className="text-right">{row.committed}</TableCell>
                  <TableCell className="text-right">{row.unitsInStock}</TableCell>
                  <TableCell className={cn("text-right", row.withoutSerial < 0 && "text-destructive")}>{row.withoutSerial}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="mt-2 text-xs text-muted-foreground">
            Without a serial = stock − committed − units in stock. Above 0 is normal: that stock gets its serials when it is
            sold (or with Adjust stock → Register on the product). Below 0: more units than stock left to sell them from,
            to check with Adjust stock.
          </p>
        </details>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Select value={status ?? ALL} onValueChange={(value) => setParam("status", value === ALL ? undefined : value)}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Any status</SelectItem>
            {Object.entries(serialItemStatusLabels).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={warehouseId === undefined ? ALL : String(warehouseId)}
          onValueChange={(value) => setParam("warehouse", value === ALL ? undefined : value)}
        >
          <SelectTrigger className="w-48" aria-label="Warehouse">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Any warehouse</SelectItem>
            {warehouses.data
              ?.filter((warehouse) => !warehouse.isDeleted || warehouse.id === warehouseId)
              .map((warehouse) => (
                <SelectItem key={warehouse.id} value={String(warehouse.id)}>
                  {warehouse.name}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
        {productId && (
          <button type="button" className="text-sm underline underline-offset-4" onClick={() => setParam("productId", undefined)}>
            Showing one product only: show all
          </button>
        )}
        {items.data && (
          <span className="text-sm text-muted-foreground">
            {items.data.total > items.data.data.length
              ? `Newest ${items.data.data.length} of ${items.data.total}`
              : `${items.data.total} unit(s)`}
          </span>
        )}
      </div>
      {items.isError ? (
        <QueryError error={items.error} />
      ) : (
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Serial</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Accessories</TableHead>
                <TableHead>Pallet</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Warehouse</TableHead>
                <TableHead>Registered</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.isPending ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-muted-foreground">
                    Loading…
                  </TableCell>
                </TableRow>
              ) : items.data.data.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-muted-foreground">
                    No units found.
                  </TableCell>
                </TableRow>
              ) : (
                items.data.data.map((item) => (
                  <TableRow key={item.id} className="cursor-pointer" onClick={() => navigate(`/serial-items/${item.id}`)}>
                    <TableCell className="font-mono">
                      <Link to={`/serial-items/${item.id}`} onClick={(event) => event.stopPropagation()}>
                        {item.serialNumber}
                      </Link>
                    </TableCell>
                    <TableCell>{item.product.sku}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {item.accessories.map((accessory) => accessory.serialNumber).join(", ") || "—"}
                    </TableCell>
                    <TableCell>{item.palletNumber ?? "—"}</TableCell>
                    <TableCell>
                      <SerialItemStatusLabel status={item.status} />
                    </TableCell>
                    <TableCell>{warehouseName(item.warehouseId)}</TableCell>
                    <TableCell>{format.date(item.createdAt)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}

export function SerialItemStatusLabel({ status }: { status: SerialItemStatus }) {
  return (
    <span className={cn(status === "inStock" && "text-primary", status === "removed" && "text-muted-foreground")}>
      {serialItemStatusLabels[status]}
    </span>
  )
}

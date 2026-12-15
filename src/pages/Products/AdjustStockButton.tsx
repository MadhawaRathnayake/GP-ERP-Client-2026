import { MinusIcon, PackagePlusIcon, PlusIcon, ScanBarcodeIcon } from "lucide-react"
import { useState } from "react"

import { useCan } from "@/app/auth"
import { TopBarButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { WarehouseSelect } from "@/components/WarehouseSelect"
import { cn } from "@/lib/utils"
import { useWarehouseName } from "@/pages/Admin/api"
import { useSerialItems } from "@/pages/SerialItems/api"
import type { UnitInput } from "@/pages/SerialItems/types"
import { UnitsEditor } from "@/pages/SerialItems/UnitsEditor"

import { useAdjustStock } from "./api"
import { onHandIn, type Product } from "./types"

type Mode = "add" | "remove" | "register"

// Adds stock or takes it out by hand, with a reason the server keeps on the stock movement. A quantity-tracked product
// takes a number; a serial-tracked one adds units by scanning their serials, removes units it has in stock, or
// registers serials for old stock that was counted without them (stock doesn't change). Always in one warehouse,
// picked each time: the server refuses taking out more than that warehouse holds, or a unit that isn't in it.
export function AdjustStockButton({ product }: { product: Product }) {
  const can = useCan()
  const adjustStock = useAdjustStock()
  const serial = product.trackingType === "serial"
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<Mode>("add")
  const [warehouseId, setWarehouseId] = useState<number | null>(null)
  const [quantity, setQuantity] = useState("")
  const [reason, setReason] = useState("")
  const [units, setUnits] = useState<UnitInput[]>([])
  const [removeIds, setRemoveIds] = useState<number[]>([])
  const [search, setSearch] = useState("")
  const warehouseName = useWarehouseName(warehouseId)
  // Everything below is about the picked warehouse: what it holds, and its units.
  const onHere = warehouseId === null ? 0 : onHandIn(product, warehouseId)
  const loadUnits = open && serial && warehouseId !== null && can("SERIAL_ITEMS.VIEW")
  const inStock = useSerialItems(
    { productId: product.id, status: "inStock", warehouseId: warehouseId ?? undefined, search, limit: 100 },
    loadUnits,
  )
  // Every unit in the warehouse (in stock, or sold and not yet issued): on hand beyond them has no serial yet, as the
  // server counts it for Register.
  const unitCount = useSerialItems({ productId: product.id, warehouseId: warehouseId ?? undefined, limit: 1 }, loadUnits)
  const withoutSerial = unitCount.data ? onHere - unitCount.data.total : 0

  const changeOpen = (next: boolean) => {
    if (!next) {
      setMode("add")
      setWarehouseId(null)
      setQuantity("")
      setReason("")
      setUnits([])
      setRemoveIds([])
      setSearch("")
    }
    setOpen(next)
  }
  const switchMode = (next: Mode) => {
    setMode(next)
    setUnits([])
    setRemoveIds([])
  }
  // Units chosen or scanned belong to the warehouse they were picked for.
  const changeWarehouse = (next: number) => {
    setWarehouseId(next)
    switchMode(mode === "register" ? "add" : mode)
  }

  const amount = /^\d+$/.test(quantity) ? Number(quantity) : 0
  // Taking out may lower neither free stock in the warehouse (on hand − reserved on transfers) nor available stock
  // below zero (committed and reserved goods stay).
  const reservedHere = product.stockOnHand.find((level) => level.warehouseId === warehouseId)?.reserved ?? 0
  const removable = Math.min(onHere - reservedHere, product.stockAvailable)
  const tooMany = !serial && mode === "remove" && warehouseId !== null && amount > removable
  const count = !serial ? amount : mode === "remove" ? removeIds.length : units.length
  const after = mode === "add" ? product.stockAvailable + count : mode === "remove" ? product.stockAvailable - count : product.stockAvailable
  const ready = count > 0 && !tooMany && reason.trim() !== "" && warehouseId !== null

  const save = () => {
    if (warehouseId === null) return
    const base = { id: product.id, warehouseId, reason: reason.trim() }
    const body = !serial
      ? { ...base, quantity: mode === "add" ? amount : -amount }
      : mode === "add"
        ? { ...base, add: units }
        : mode === "remove"
          ? { ...base, remove: removeIds }
          : { ...base, register: units }
    adjustStock.mutate(body, { onSuccess: () => changeOpen(false) })
  }

  const modes: { mode: Mode; label: string; icon: typeof PlusIcon }[] = [
    { mode: "add", label: "Add", icon: PlusIcon },
    { mode: "remove", label: "Remove", icon: MinusIcon },
    ...(serial && withoutSerial > 0 ? [{ mode: "register" as const, label: "Register", icon: ScanBarcodeIcon }] : []),
  ]

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <TopBarButton icon={PackagePlusIcon} label="Adjust stock" />
      </DialogTrigger>
      <DialogContent className={serial ? "sm:max-w-2xl" : undefined}>
        <DialogHeader>
          <DialogTitle>Adjust stock of {product.sku}</DialogTitle>
          <DialogDescription>
            {product.stockAvailable} available now
            {warehouseName && `, ${onHere} on hand in ${warehouseName}`}
            {serial && withoutSerial > 0 && ` (${withoutSerial} of them without a serial)`}. The change and its reason
            are kept in the product&apos;s stock history.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="adjust-warehouse">Warehouse</Label>
            <WarehouseSelect id="adjust-warehouse" value={warehouseId} onChange={changeWarehouse} />
          </div>

          <div className="flex gap-2">
            {modes.map(({ mode: value, label, icon: Icon }) => (
              <Button key={value} type="button" variant={mode === value ? "default" : "outline"} onClick={() => switchMode(value)}>
                <Icon />
                {label}
              </Button>
            ))}
          </div>

          {!serial && (
            <div className="space-y-2">
              <Label htmlFor="quantity">Quantity</Label>
              <Input id="quantity" inputMode="numeric" value={quantity} onFocus={(event) => event.currentTarget.select()} onChange={(event) => setQuantity(event.target.value.replace(/\D/g, ""))} />
              {tooMany && (
                <p className="text-sm text-destructive">
                  At most {removable} can be taken out of {warehouseName}: {onHere} on hand there, {product.stockAvailable}{" "}
                  available in all.
                </p>
              )}
            </div>
          )}

          {serial && mode !== "remove" && (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">
                {mode === "add"
                  ? "Scan each new unit. Stock goes up by one per unit."
                  : `Scan the units already counted in stock (up to ${withoutSerial}). Stock doesn't change.`}
              </p>
              <UnitsEditor
                productId={product.id}
                units={units}
                onChange={setUnits}
                target={mode === "register" ? withoutSerial : undefined}
              />
            </div>
          )}

          {serial && mode === "remove" && warehouseId === null && (
            <p className="text-sm text-muted-foreground">Choose the warehouse to see its units.</p>
          )}

          {serial && mode === "remove" && warehouseId !== null && (
            <div className="space-y-2">
              <Input placeholder="Find a unit by serial or pallet" value={search} onChange={(event) => setSearch(event.target.value)} />
              <div className="max-h-64 space-y-1 overflow-auto rounded-md border p-2">
                {inStock.data?.data.map((unit) => (
                  // A unit scanned on a draft invoice is kept for it: take it off the invoice first.
                  <label key={unit.id} className={cn("flex items-center gap-2 text-sm", unit.pickedOn && "text-muted-foreground")}>
                    <Checkbox
                      checked={removeIds.includes(unit.id)}
                      disabled={unit.pickedOn !== null}
                      onCheckedChange={(checked) =>
                        setRemoveIds(checked ? [...removeIds, unit.id] : removeIds.filter((id) => id !== unit.id))
                      }
                    />
                    <span className="font-mono">{unit.serialNumber}</span>
                    {unit.palletNumber && <span className="text-muted-foreground">pallet {unit.palletNumber}</span>}
                    {unit.pickedOn && <span>scanned on {unit.pickedOn.draftNumber}</span>}
                  </label>
                ))}
                {inStock.data?.data.length === 0 && (
                  <p className="text-sm text-muted-foreground">No units in stock in {warehouseName} found.</p>
                )}
              </div>
              <p className="text-sm">{removeIds.length} unit(s) chosen</p>
            </div>
          )}

          {count > 0 && !tooMany && <p className="text-sm text-muted-foreground">{after} available after this.</p>}
          <div className="space-y-2">
            <Label htmlFor="reason">Reason</Label>
            <Input
              id="reason"
              placeholder="e.g. Stock count"
              value={reason}
              maxLength={500}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button disabled={adjustStock.isPending || !ready} onClick={save}>
            {adjustStock.isPending
              ? "Saving…"
              : mode === "add"
                ? "Add stock"
                : mode === "remove"
                  ? "Remove stock"
                  : "Register serials"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

import { CheckIcon, MinusIcon, PackagePlusIcon, PlusIcon, ScanBarcodeIcon, Undo2Icon, XIcon } from "lucide-react"
import { useState } from "react"
import { Link } from "react-router-dom"
import { useCan, useMe } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { ConfirmButton } from "@/components/ConfirmButton"
import { ReasonButton } from "@/components/ReasonButton"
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
import { useSerialItems, useStockCheck } from "@/pages/SerialItems/api"
import type { UnitInput } from "@/pages/SerialItems/types"
import { UnitsEditor } from "@/pages/SerialItems/scanning/UnitsEditor"
import { useAdjustStock, useDecideStockAdjustment, usePendingStockAdjustments } from "./api"
import { onHandIn, stockAdjustmentStatusLabels, type Product, type SavedStockAdjustment } from "./types"

type Mode = "add" | "remove" | "register"

// Adds stock or takes it out by hand, with a reason the server keeps on the stock movement, in one warehouse picked each
// time (the server refuses taking out more than it holds). Stock is counted: any product takes a number. A
// serial-tracked one can also add units by scanning their serials, remove units by serial, or register serials for
// stock already counted without them (stock doesn't change). Taking out a number is refused when the stock left would
// be fewer than its units with a serial: those are removed by serial.
export function AdjustStockButton({ product }: { product: Product }) {
  const can = useCan()
  const adjustStock = useAdjustStock()

  const serial = product.trackingType === "serial"

  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<Mode>("add")
  // Units by their serials instead of a number: added, or removed (also a quantity-tracked product's units).
  const [bySerial, setBySerial] = useState(serial)
  const [warehouseId, setWarehouseId] = useState<number | null>(null)
  const [quantity, setQuantity] = useState("")
  const [reason, setReason] = useState("")
  const [units, setUnits] = useState<UnitInput[]>([])
  const [removeIds, setRemoveIds] = useState<number[]>([])
  const [search, setSearch] = useState("")
  const warehouseName = useWarehouseName(warehouseId)

  const onHere = warehouseId === null ? 0 : onHandIn(product, warehouseId)

  const loadUnits = open && can("SERIAL_ITEMS.VIEW")

  // Units aren't tied to a warehouse (stock transfers move quantities), so every unit in stock can be removed.
  const inStock = useSerialItems({ productId: product.id, status: "inStock", search, limit: 100 }, loadUnits && mode === "remove" && bySerial)
  // Stock without a serial, over every warehouse, as the server counts it for Register.
  const stockCheck = useStockCheck(loadUnits, product.id)

  const withoutSerial = stockCheck.data?.[0]?.withoutSerial ?? 0

  const hasUnits = (stockCheck.data?.[0]?.unitsInStock ?? 0) > 0

  const canChooseSerial = mode !== "register" && (serial || (mode === "remove" && hasUnits))

  const changeOpen = (next: boolean) => {
    if (!next) {
      setMode("add")
      setBySerial(serial)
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
    if (!serial) setBySerial(false)
    setUnits([])
    setRemoveIds([])
  }

  const chooseBySerial = (next: boolean) => {
    setBySerial(next)
    setUnits([])
    setRemoveIds([])
  }

  const amount = /^\d+$/.test(quantity) ? Number(quantity) : 0

  // Taking out may lower neither free stock in the warehouse (on hand − reserved on transfers) nor available stock
  // below zero (committed and reserved goods stay).
  const reservedHere = product.stockOnHand.find((level) => level.warehouseId === warehouseId)?.reserved ?? 0

  const removable = Math.min(onHere - reservedHere, product.stockAvailable)

  const byNumber = mode !== "register" && !bySerial

  const tooMany = byNumber && mode === "remove" && warehouseId !== null && amount > removable

  const count = byNumber ? amount : mode === "remove" ? removeIds.length : units.length

  const after = mode === "add" ? product.stockAvailable + count : mode === "remove" ? product.stockAvailable - count : product.stockAvailable

  const ready = count > 0 && !tooMany && reason.trim() !== "" && warehouseId !== null

  const save = () => {
    if (warehouseId === null) return
    const base = { id: product.id, warehouseId, reason: reason.trim() }
    const body = byNumber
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
            {serial && withoutSerial > 0 && ` (${withoutSerial} in all without a serial number)`}. The change and its reason
            are kept in the product&apos;s stock history.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="adjust-warehouse">Warehouse</Label>
            <WarehouseSelect id="adjust-warehouse" value={warehouseId} onChange={setWarehouseId} />
          </div>
          <div className="flex gap-2">
            {modes.map(({ mode: value, label, icon: Icon }) => (
              <Button key={value} type="button" variant={mode === value ? "default" : "outline"} onClick={() => switchMode(value)}>
                <Icon />
                {label}
              </Button>
            ))}
          </div>
          {canChooseSerial && (
            <div className="flex gap-2">
              <Button type="button" size="sm" variant={bySerial ? "outline" : "secondary"} onClick={() => chooseBySerial(false)}>
                A number
              </Button>
              <Button type="button" size="sm" variant={bySerial ? "secondary" : "outline"} onClick={() => chooseBySerial(true)}>
                By serial number
              </Button>
            </div>
          )}
          {byNumber && (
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
          {!byNumber && mode !== "remove" && (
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
          {!byNumber && mode === "remove" && (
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
                  <p className="text-sm text-muted-foreground">No units in stock found.</p>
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

// The product's adjustments waiting for approval (Admin → Approvals → Stock adjustments), each with Approve and Reject by
// permission, and Cancel for the one who asked. Shows nothing when none wait.
export function PendingStockAdjustments({ product }: { product: Product }) {
  const can = useCan()
  const pending = usePendingStockAdjustments(product, can("STOCK_ADJUSTMENTS.VIEW") || can("PRODUCTS.ADJUST_STOCK"))

  const adjustments = pending.data?.data ?? []

  if (adjustments.length === 0) return null

  return (
    <div className="space-y-2 rounded-xl border bg-card p-4">
      <p className="font-medium">Stock adjustments waiting for approval</p>
      <div className="divide-y">
        {adjustments.map((adjustment) => (
          <PendingAdjustmentRow key={adjustment.id} adjustment={adjustment} />
        ))}
      </div>
    </div>
  )
}

function PendingAdjustmentRow({ adjustment }: { adjustment: SavedStockAdjustment }) {
  const can = useCan()
  const me = useMe()
  const format = useFormat()
  const decide = useDecideStockAdjustment()
  const warehouseName = useWarehouseName(adjustment.warehouseId)

  const change = adjustment.stockChange > 0 ? `Add ${adjustment.stockChange}` : adjustment.stockChange < 0 ? `Remove ${-adjustment.stockChange}` : "Register serials"

  const isRequester = adjustment.creator !== null && me.data?.id === adjustment.creator.id

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0 text-sm">
        <Link to={`/stock-adjustments/${adjustment.id}`} className="font-medium hover:underline">
          {change}
          {warehouseName && ` in ${warehouseName}`}: {adjustment.reason}
        </Link>
        <p className="text-muted-foreground">
          {stockAdjustmentStatusLabels[adjustment.status]}
          {adjustment.creator && ` · asked by ${adjustment.creator.name}`} on {format.date(adjustment.createdAt)}
        </p>
      </div>
      <div className="flex gap-2">
        {can("STOCK_ADJUSTMENTS.APPROVE") && (
          <ConfirmButton
            icon={CheckIcon}
            label="Approve"
            title="Approve this stock adjustment?"
            description={`${change}${warehouseName ? ` in ${warehouseName}` : ""}. Stock changes as soon as it's approved.`}
            primary
            pending={decide.isPending}
            onConfirm={(close) => decide.mutate({ id: adjustment.id, action: "approve" }, { onSuccess: close })}
          />
        )}
        {can("STOCK_ADJUSTMENTS.REJECT") && (
          <ReasonButton
            icon={XIcon}
            label="Reject"
            title="Reject this stock adjustment?"
            description="Stock doesn't change. The reason is kept with the request."
            destructive
            pending={decide.isPending}
            onConfirm={(reason, close) => decide.mutate({ id: adjustment.id, action: "reject", reason }, { onSuccess: close })}
          />
        )}
        {isRequester && can("PRODUCTS.ADJUST_STOCK") && (
          <Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => decide.mutate({ id: adjustment.id, action: "cancel" })}>
            <Undo2Icon />
            Cancel request
          </Button>
        )}
      </div>
    </div>
  )
}

import { SaveIcon } from "lucide-react"
import { useState } from "react"
import { useParams } from "react-router-dom"
import { PageLoader } from "@/components/PageLoader"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { WarehouseSelect } from "@/components/WarehouseSelect"
import { cn } from "@/lib/utils"
import { readScanWarehouse, saveScanWarehouse } from "@/pages/SerialItems/scanning/scan"
import type { UnitInput } from "@/pages/SerialItems/types"
import { UnitsEditor } from "@/pages/SerialItems/scanning/UnitsEditor"
import { useAddSerials, useGoodsReceivedNote } from "./api"

// Optional, on the warehouse's phone (Zebra TC21): pick a serial-tracked line, scan each unit (and its accessories),
// save. The goods are already in stock (the delivery put them there); this records their serial numbers, in the
// warehouse picked at the top (remembered on the phone). Can be done in parts, at any time.
export function GoodsReceivedNoteSerialsPage() {
  const { id = "" } = useParams()
  const { data: note, isPending, isError, error } = useGoodsReceivedNote(id)
  const addSerials = useAddSerials()

  const [productId, setProductId] = useState<string | null>(null)

  const [units, setUnits] = useState<UnitInput[]>([])

  const [warehouseId, setWarehouseId] = useState(readScanWarehouse)

  if (isPending) return <PageLoader />

  if (isError) return <QueryError error={error} />

  const lines = note.items.filter((item) => item.product.trackingType === "serial" && item.receivedQuantity > 0)

  const open = lines.filter((item) => item.serialsMissing > 0)

  const line = lines.find((item) => item.productId === productId) ?? open[0]

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <TopBarActions>
        <BackButton to={`/goods-received-notes/${note.id}`} label={note.grnNumber} />
      </TopBarActions>
      <h1 className="text-xl font-semibold">Serial numbers for {note.grnNumber}</h1>
      <div className="space-y-1.5">
        <Label htmlFor="scan-warehouse">Warehouse the units are in</Label>
        <WarehouseSelect
          id="scan-warehouse"
          value={warehouseId}
          onChange={(id) => {
            setWarehouseId(id)
            saveScanWarehouse(id)
          }}
          className="h-12 w-full"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        {lines.map((item) => (
          <Button
            key={item.productId}
            type="button"
            variant={item.productId === line?.productId ? "default" : "outline"}
            className="h-auto flex-col items-start py-2"
            // Scanned units belong to the line they were scanned for: save them before moving on.
            disabled={units.length > 0 && item.productId !== line?.productId}
            onClick={() => setProductId(item.productId)}
          >
            <span>{item.product.sku}</span>
            <span className={cn("text-xs", item.serialsMissing > 0 ? "opacity-90" : "opacity-60")}>
              {item.serialsEntered} / {item.receivedQuantity} scanned
            </span>
          </Button>
        ))}
      </div>
      {!line ? (
        <p className="text-sm text-muted-foreground">Every unit received so far has its serial number.</p>
      ) : line.serialsMissing === 0 ? (
        <p className="text-sm text-muted-foreground">Every {line.product.sku} received so far has its serial number.</p>
      ) : (
        <div className="space-y-4">
          <p className="text-sm">
            {line.product.title}: {line.serialsMissing} still to scan.
          </p>
          {/* A new editor per line, so its pending accessory scan doesn't carry over. */}
          <UnitsEditor key={line.productId} productId={line.productId} units={units} onChange={setUnits} target={line.serialsMissing} />
          <Button
            className="h-12 w-full"
            disabled={addSerials.isPending || units.length === 0 || warehouseId === null}
            onClick={() =>
              warehouseId !== null &&
              addSerials.mutate({ id: note.id, warehouseId, productId: line.productId, units }, { onSuccess: () => setUnits([]) })
            }
          >
            <SaveIcon />
            {addSerials.isPending ? "Saving…" : warehouseId === null ? "Choose the warehouse first" : `Save ${units.length} serial number(s)`}
          </Button>
        </div>
      )}
    </div>
  )
}

import { Trash2Icon } from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { WarehouseSelect } from "@/components/WarehouseSelect"
import { cn } from "@/lib/utils"
import { readScanWarehouse, saveScanWarehouse } from "@/pages/SerialItems/scanning/scan"
import { SerialScanner, type ScanTarget } from "@/pages/SerialItems/scanning/SerialScanner"
import { serialProgress, serialsStillNeeded, type Invoice, type InvoiceScanRequest, type InvoiceScanResult } from "./types"

interface InvoiceUnitsScannerProps {
  invoice: Pick<Invoice, "id" | "status" | "items" | "serialPicks">
  // "invoice" or "warranty invoice", for the messages.
  documentName: string
  scan: (request: InvoiceScanRequest) => Promise<InvoiceScanResult>
  release: (serialItemId: number) => void
  releasing: boolean
}

// The body of the scan pages of sales and warranty invoices, used on the warehouse's phone (Zebra TC21). Every scan is
// saved at once, so nothing is lost if the phone drops. A serial-tracked product needs a unit for each before
// finalizing; a quantity-tracked one may have some ("optional"). Units are scanned in one warehouse (remembered on the
// phone), the one its delivery note is issued from.
export function InvoiceUnitsScanner({ invoice, documentName, scan, release, releasing }: InvoiceUnitsScannerProps) {
  const [chosenWarehouseId, setChosenWarehouseId] = useState(readScanWarehouse)

  const products = serialProgress(invoice)

  const stillNeeded = serialsStillNeeded(products)

  const targets: ScanTarget[] = products.map((product) => ({
    productId: product.productId,
    sku: product.sku,
    description: product.description,
    room: product.quantity - product.picks.length,
  }))

  const isDraft = invoice.status === "draft" || invoice.status === "prepared"

  // Once a unit is scanned, the rest must come from the same warehouse (the server refuses others).
  const scannedIn = invoice.serialPicks.find((pick) => pick.serialItem.warehouseId !== null)?.serialItem.warehouseId ?? null

  const warehouseId = scannedIn ?? chosenWarehouseId

  const onScan = async (code: string, newSerialProductId?: string) => {
    if (warehouseId === null) throw new Error("Choose the warehouse first")
    const { added, skipped, isNew } = await scan({ id: invoice.id, code, warehouseId, newSerialProductId })
    if (isNew) return `${added[0]!.serialNumber} (${added[0]!.sku}) added as a new serial number`
    if (added.length === 1) return `${added[0]!.serialNumber} (${added[0]!.sku}) added`
    return `${added.length} units of pallet ${code} added${skipped ? `, ${skipped} skipped` : ""}`
  }

  return (
    <>
      {!isDraft ? (
        <p className="text-sm text-muted-foreground">Serials are scanned on a draft; this {documentName} isn&apos;t one any more.</p>
      ) : (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="scan-warehouse">Warehouse the units come from</Label>
            <WarehouseSelect
              id="scan-warehouse"
              value={warehouseId}
              disabled={scannedIn !== null}
              onChange={(id) => {
                setChosenWarehouseId(id)
                saveScanWarehouse(id)
              }}
              className="h-12 w-full"
            />
            {scannedIn !== null && (
              <p className="text-xs text-muted-foreground">All units of an invoice come from one warehouse. Take the scanned units off to change it.</p>
            )}
          </div>
          <SerialScanner
            onScan={onScan}
            targets={targets}
            disabled={targets.every((target) => target.room <= 0) || warehouseId === null}
            placeholder={warehouseId === null ? "Choose the warehouse first" : "Scan a serial, WiFi serial or pallet"}
          />
          <p className={cn("text-sm font-medium", stillNeeded === 0 && "text-primary")}>
            {stillNeeded === 0 ? `Every required unit is scanned: the ${documentName} can be finalized.` : `${stillNeeded} unit(s) still to scan`}
          </p>
        </>
      )}
      <div className="space-y-3">
        {products.map((product) => (
          <section key={product.productId} className="rounded-md border p-3">
            <h2 className="flex flex-wrap items-baseline justify-between gap-2 text-sm font-medium">
              <span>
                {product.sku} <span className="font-normal text-muted-foreground">{product.description}</span>
              </span>
              <span className={product.required && product.picks.length < product.quantity ? "text-destructive" : "text-primary"}>
                {product.picks.length} / {product.quantity}
                {!product.required && <span className="ml-1 font-normal text-muted-foreground">(optional)</span>}
              </span>
            </h2>
            <ul className="mt-2 space-y-1">
              {product.picks.map(({ serialItem }) => (
                <li key={serialItem.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-mono">
                    {serialItem.serialNumber}
                    {serialItem.accessories.map((accessory) => (
                      <span key={accessory.serialNumber} className="block text-xs text-muted-foreground">
                        {accessory.accessory.name}: {accessory.serialNumber}
                      </span>
                    ))}
                  </span>
                  {isDraft && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Take ${serialItem.serialNumber} off`}
                      disabled={releasing}
                      onClick={() => release(serialItem.id)}
                    >
                      <Trash2Icon />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  )
}

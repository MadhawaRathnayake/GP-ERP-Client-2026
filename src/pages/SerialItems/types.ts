// Mirrors SerialItemStatus in GP-ERP-Server/prisma/schema.prisma: in stock, sold on a finalized invoice, used as a
// repair part (set by the repairs module, not built yet), taken out by a stock adjustment, or on a sent stock transfer
// (in no warehouse until it is received). Replaced: a sold unit taken back under warranty, its replacement issued
// (pages/WarrantyInvoices); it can't be claimed again.
export type SerialItemStatus = "inStock" | "sold" | "usedForRepair" | "removed" | "inTransit" | "replaced"

export const serialItemStatusLabels: Record<SerialItemStatus, string> = {
  inStock: "In stock",
  sold: "Sold",
  usedForRepair: "Used for a repair",
  removed: "Removed",
  inTransit: "In transit",
  replaced: "Replaced under warranty",
}

// One physical unit of a serial-tracked product.
export interface SerialItemSummary {
  id: number
  // Exactly as on the product; unique across all products, ignoring case.
  serialNumber: string
  palletNumber: string | null
  status: SerialItemStatus
  // Where it is (useWarehouseName in pages/Admin/api.ts): set while in stock or sold and not yet issued.
  warehouseId: number | null
  productId: string
  product: { id: string; sku: string; title: string }
  invoiceId: number | null
  // The invoice it is sold on.
  invoice: { id: number; invoiceNumber: string | null } | null
  accessories: { serialNumber: string; accessory: { id: string; name: string } }[]
  // The draft invoice it is scanned on: kept for it, so it can't be removed.
  pickedOn: { id: number; draftNumber: string } | null
  createdAt: string
}

export interface SerialItem extends SerialItemSummary {
  goodsReceivedNoteDeliveryId: number | null
  invoice: {
    id: number
    invoiceNumber: string | null
    finalizedAt: string | null
    customer: { id: string; code: string; name: string }
  } | null
  // Its history, oldest first. fromStatus null = registered.
  movements: {
    id: number
    fromStatus: SerialItemStatus | null
    toStatus: SerialItemStatus
    goodsReceivedNoteDeliveryId: number | null
    invoice: { id: number; invoiceNumber: string | null } | null
    remarks: string | null
    creator: { id: string; name: string } | null
    createdAt: string
  }[]
  creator: { id: string; name: string } | null
  modifiedAt: string | null
}

export interface SerialItemPage {
  data: SerialItemSummary[]
  total: number
}

// A new unit as scanned.
export interface UnitInput {
  serialNumber: string
  palletNumber: string | null
  accessories: { accessoryId: string; serialNumber: string }[]
}

export interface SerialNumberCheck {
  serialNumber: string
  // repeated = earlier in the same list; exists = already a unit or an accessory serial.
  result: "new" | "repeated" | "exists"
  existing: { serialItemId: number; sku: string } | null
}

// A product's stock and units, over every warehouse (stockWithoutSerial in the server's serial-items.units.ts).
export interface StockCheckRow {
  productId: string
  sku: string
  title: string
  // On hand in every warehouse, plus in transit.
  stock: number
  // Committed to finalized invoices and repairs.
  committed: number
  // Units in stock that no repair holds.
  unitsInStock: number
  // What can still go without a serial number: normal above 0 (its serials are recorded when it is sold). Below 0:
  // data from before the rule.
  withoutSerial: number
}

export interface SerialItemUpdate {
  id: number
  serialNumber?: string
  palletNumber?: string | null
  accessories?: { accessoryId: string; serialNumber: string }[]
}

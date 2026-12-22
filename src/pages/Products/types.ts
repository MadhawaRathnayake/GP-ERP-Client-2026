import type { PillTone } from "@/components/StatusPill"
import type { Approval } from "@/pages/InternalRequisitions/types"
import type { UnitInput } from "@/pages/SerialItems/types"

// Stock is always counted. quantity: a sale may record serial numbers, but needn't; serial: every unit sold or used on a
// repair needs its serial number. A change affects only documents made after it.
export type TrackingType = "quantity" | "serial"

// "10 years" when it's whole years, otherwise "18 months".
export const warrantyLabel = (months: number) =>
  months > 0 && months % 12 === 0 ? `${months / 12} year${months === 12 ? "" : "s"}` : `${months} months`

// On hand in one warehouse; its name from `useWarehouses()` (pages/Admin/api.ts).
export interface StockOnHand {
  warehouseId: number
  onHand: number
  // Of on hand, what is on stock transfers from here, not yet sent: it can't be sold or issued.
  reserved: number
}

// On hand in one warehouse, 0 when it holds none.
export const onHandIn = (product: Pick<Product, "stockOnHand">, warehouseId: number) =>
  product.stockOnHand.find((level) => level.warehouseId === warehouseId)?.onHand ?? 0

export interface Product {
  // "PROD000001"
  id: string
  sku: string
  title: string
  description: string | null
  // "CAT0001"
  categoryId: string
  manufacturer: string | null
  countryOfOrigin: string | null
  imageUrl: string | null
  documentUrl: string | null
  slug: string | null
  warrantyMonths: number
  // Current price, cost and stock. The server records every change to them as a price, cost or stock movement.
  price: number
  cost: number
  // The product's own VAT percent, used only when the company's VAT method is perProduct. null = the company's rate;
  // 0 = exempt.
  vatRate: number | null
  // The stock figures (GP-ERP-Server docs/plans/warehouses.md §3). Not on the product form: they change through GRNs,
  // invoices, delivery notes and stock adjustments.
  // What can still be sold: on hand in every warehouse − committed − reserved on stock transfers.
  stockAvailable: number
  // Sold on a finalized invoice, still on a shelf until its delivery note is issued.
  stockCommitted: number
  // Sent on a stock transfer, not yet received.
  stockInTransit: number
  // What is physically in each warehouse holding some, in warehouse id order.
  stockOnHand: StockOnHand[]
  // Set by the server; goes up with every stock change of any product. Of two copies, the higher one has newer stock.
  stockVersion: number
  additionalInfo: string | null
  trackingType: TrackingType
  createdBy: string | null
  createdAt: string
  modifiedBy: string | null
  modifiedAt: string | null
  // true = deleted; it can be restored.
  isDeleted: boolean
}

// A product in the list every page keeps (GET /products/sync, the server's productRow): what lists, pickers and forms
// show. Never cost: it's on the full record (`useProduct(id)`), for users who open the product.
export const productRowFields = [
  "id",
  "sku",
  "title",
  "description",
  "categoryId",
  "manufacturer",
  "countryOfOrigin",
  "imageUrl",
  "warrantyMonths",
  "price",
  "vatRate",
  "stockAvailable",
  "stockCommitted",
  "stockInTransit",
  "stockOnHand",
  "stockVersion",
  "trackingType",
  "isDeleted",
] as const satisfies readonly (keyof Product)[]

export type ProductRow = Pick<Product, (typeof productRowFields)[number]>
// On create, price and cost default to 0, and the other optional fields to null. Stock starts at 0.
export type NewProduct = Pick<Product, "sku" | "title" | "categoryId" | "warrantyMonths" | "trackingType"> &
  Partial<
    Pick<
      Product,
      | "description"
      | "manufacturer"
      | "countryOfOrigin"
      | "imageUrl"
      | "documentUrl"
      | "slug"
      | "price"
      | "cost"
      | "vatRate"
      | "additionalInfo"
    >
  >
// One product's current stock, as GET /stock and the live stock stream send it.
export type StockLevel = Pick<
  Product,
  "id" | "stockAvailable" | "stockCommitted" | "stockInTransit" | "stockOnHand" | "stockVersion"

>

// One change of a product's stock (GET /stock/movements), newest first. Which figure each kind changes: GP-ERP-Server
// docs/plans/warehouses.md §3.
export type StockMovementKind =
  | "received"
  | "committed"
  | "released"
  | "issued"
  | "returned"
  | "adjusted"
  | "imported"
  | "reserved"
  | "unreserved"
  | "reservedForInvoice"
  | "unreservedForInvoice"
  | "sent"
  | "transferReceived"
  | "receivedForInvoice"
  | "unissued"

export const stockMovementKindLabels: Record<StockMovementKind, string> = {
  received: "Received",
  committed: "Committed",
  released: "Released",
  issued: "Issued",
  returned: "Returned",
  adjusted: "Adjusted",
  imported: "Imported",
  reserved: "Reserved for a transfer",
  unreserved: "Transfer reservation given back",
  reservedForInvoice: "Invoice's stock reserved for a transfer",
  unreservedForInvoice: "Invoice's stock given back from a transfer",
  sent: "Sent on a transfer",
  transferReceived: "Received from a transfer",
  receivedForInvoice: "Received from a transfer, for its invoice",
  unissued: "Back from a reopened or cancelled repair",
}

export interface StockMovement {
  id: number
  kind: StockMovementKind
  // The warehouse whose on hand changed; null when only committed and available changed.
  warehouseId: number | null
  // Signed change of the figure balanceAfter is about.
  quantity: number
  // On hand in the warehouse when it changed, else available stock, else reserved in the warehouse.
  balanceAfter: number
  // The source document's number, or a stock adjustment's.
  reference: string | null
  remarks: string | null
  invoiceId: number | null
  goodsReceivedNoteId: number | null
  stockTransferId: number | null
  creator: { id: string; name: string } | null
  createdAt: string
}

export interface StockMovementPage {
  data: StockMovement[]
  total: number
}

// Stock changed by hand, with the reason (PRODUCTS.ADJUST_STOCK). Exactly one of: quantity (any product: + adds,
// - takes); add, remove or register (serial-tracked: units added or removed by serial, with the stock; register gives
// serials to stock already counted without them, and doesn't change stock).
// warehouseId: the warehouse whose stock changes.
export type StockAdjustment = { id: string; warehouseId: number; reason: string } & (
  | { quantity: number }
  | { add: UnitInput[] }
  | { remove: number[] }
  | { register: UnitInput[] }
)
// A saved stock adjustment: pending until approved when Admin → Approvals asks for it, else approved at once (stock
// changes only then). stockChange: what it does to stock (+ adds, - takes; 0 for registering serials).
export type StockAdjustmentStatus = "pending" | "approved" | "rejected" | "cancelled"

export const stockAdjustmentStatusLabels: Record<StockAdjustmentStatus, string> = {
  pending: "Waiting for approval",
  approved: "Approved",
  rejected: "Rejected",
  cancelled: "Cancelled",
}

export const stockAdjustmentStatusTones: Record<StockAdjustmentStatus, PillTone> = {
  pending: "warn",
  approved: "good",
  rejected: "bad",
  cancelled: "neutral",
}

export interface SavedStockAdjustment {
  id: number
  status: StockAdjustmentStatus
  product: { id: string; sku: string; title: string }
  warehouseId: number
  reason: string
  stockChange: number
  // What was asked, as sent: exactly one of these.
  change: { quantity?: number; add?: UnitInput[]; remove?: number[]; register?: UnitInput[] }
  createdAt: string
  creator: { id: string; name: string } | null
}

/** What the adjustment does, in words: "Add 3", "Remove 2 by serial", "Register 4 serials". */
export function changeWords({ change, stockChange }: SavedStockAdjustment) {
  if (change.add) return `Add ${change.add.length} by serial`
  if (change.remove) return `Remove ${change.remove.length} by serial`
  if (change.register) return `Register ${change.register.length} serials`
  return stockChange > 0 ? `Add ${stockChange}` : `Remove ${-stockChange}`
}

export interface StockAdjustmentResult {
  adjustment: SavedStockAdjustment
  // Every decision on it, oldest first.
  approvals: Approval[]
  // Only the product's stock as it is now; cost and price are not sent.
  product: Pick<Product, "id" | "stockAvailable" | "stockCommitted" | "stockInTransit" | "stockOnHand" | "stockVersion">
}

// The list's filters. q: words of at least 3 characters, found in the product's SKU or title, or the reason. Users with
// PRODUCTS.ADJUST_STOCK but not STOCK_ADJUSTMENTS.VIEW get only their own adjustments.
export interface StockAdjustmentQuery {
  q?: string
  status?: StockAdjustmentStatus
  page: number
  limit: number
}

export interface StockAdjustmentPage {
  data: SavedStockAdjustment[]
  total: number
}

export type ProductUpdate = Partial<NewProduct & { isDeleted: boolean }> & { id: string }

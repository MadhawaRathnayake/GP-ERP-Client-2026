import type { UnitInput } from "@/pages/SerialItems/types"

// quantity = counted only; serial = every unit has a serial number.
export type TrackingType = "quantity" | "serial"

// "10 years" when it's whole years, otherwise "18 months".
export const warrantyLabel = (months: number) =>
  months > 0 && months % 12 === 0 ? `${months / 12} year${months === 12 ? "" : "s"}` : `${months} months`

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
  // What can still be sold: on hand in every warehouse − committed to finalized invoices not yet issued. Not on the
  // product form: it changes through GRNs, invoices, delivery notes and stock adjustments.
  stockAvailable: number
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
  "stockAvailable",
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
      | "additionalInfo"
    >
  >

// One product's current stock, as GET /stock and the live stock stream send it.
export type StockLevel = Pick<Product, "id" | "stockAvailable" | "stockVersion">

// Stock changed by hand, with the reason (PRODUCTS.ADJUST_STOCK). Exactly one of: quantity (quantity-tracked: + adds,
// - takes); add, remove or register (serial-tracked: its stock moves with its units; register gives serials to old
// stock that was counted without them, and doesn't change stock).
// warehouseId: the warehouse whose stock changes.
export type StockAdjustment = { id: string; warehouseId: number; reason: string } & (
  | { quantity: number }
  | { add: UnitInput[] }
  | { remove: number[] }
  | { register: UnitInput[] }
)

export type ProductUpdate =Partial<NewProduct & { isDeleted: boolean }> & { id: string }

// A product change found in Contentful, waiting to be synced into the ERP or already synced
// (GP-ERP-Server/src/modules/master-data/product-sync).
export type SyncChangeStatus = "pending" | "synced" | "autoSynced" | "superseded"
export type SyncChangeKind = "create" | "update" | "delete"
export type SyncFieldValue = string | boolean | null

export interface SyncChange {
  id: number
  // Null until a new product is synced.
  productId: string | null
  sku: string
  contentfulEntryId: string
  kind: SyncChangeKind
  changes: { field: string; erp: SyncFieldValue; cms: SyncFieldValue }[]
  warnings: { code: string; message: string; blocking: boolean }[]
  status: SyncChangeStatus
  syncedAt: string | null
  // Why the automatic sync failed.
  error: string | null
  // When it was found; it syncs itself 24 hours later.
  createdAt: string
  // Who synced it.
  modifiedBy: string | null
}

export interface SyncChangePage {
  data: SyncChange[]
  total: number
}

export interface SyncSummary {
  pending: number
  // Pending changes a blocking warning keeps from syncing.
  blocked: number
}

export interface SyncAllResult {
  synced: number
  failed: { id: number; sku: string; message: string }[]
}

export const syncChangeKindLabels: Record<SyncChangeKind, string> = {
  create: "New product",
  update: "Changed",
  delete: "Deleted",
}

// The server's field names, in words. A field not listed shows its own name.
export const syncFieldLabels: Record<string, string> = {
  sku: "SKU",
  title: "Name",
  modelNumber: "Model number",
  forSale: "For sale",
  isDeleted: "Deleted",
  description: "Description",
  additionalInfo: "Additional info",
  manufacturer: "Manufacturer",
  countryOfOrigin: "Country of origin",
  slug: "Slug",
  imageUrl: "Image",
  documentUrl: "Document",
  categoryId: "Category",
  warrantyMonths: "Warranty (months)",
}

export const AUTO_SYNC_HOURS = 24

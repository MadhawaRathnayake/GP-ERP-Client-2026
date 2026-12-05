import type { Approval } from "@/pages/InternalRequisitions/types"
import type { TrackingType } from "@/pages/Products/types"

// Mirrors StockTransferStatus in GP-ERP-Server/prisma/schema.prisma (docs/plans/warehouses.md §5.4): pending until
// approved or rejected (approved at once when Admin → Approvals turns approval off); editing a rejected one submits it
// again. The first shipment makes it inTransit; completed once every line is fully sent and received. cancelled: stopped
// before anything was sent. Its stock is reserved in the source from the moment it is made until it is sent.
export type StockTransferStatus = "pending" | "approved" | "rejected" | "inTransit" | "completed" | "cancelled"

export const statusLabels: Record<StockTransferStatus, string> = {
  pending: "Pending approval",
  approved: "Approved, to send",
  rejected: "Rejected",
  inTransit: "In transit",
  completed: "Completed",
  cancelled: "Cancelled",
}

// What the server lets change in each status (stock-transfers.service.ts).
export const isEditable = (status: StockTransferStatus) => status === "pending" || status === "rejected"
export const isCancellable = (status: StockTransferStatus) => status === "pending" || status === "approved" || status === "rejected"
export const canShip = (status: StockTransferStatus) => status === "approved" || status === "inTransit"

interface Person {
  id: string
  name: string
}

export interface StockTransferSummary {
  id: number
  // "ST26DEC01000001"
  stockTransferNumber: string
  // Names from useWarehouseName (pages/Admin/api.ts).
  fromWarehouseId: number
  toWarehouseId: number
  status: StockTransferStatus
  remarks: string | null
  cancelReason: string | null
  cancelledBy: string | null
  cancelledAt: string | null
  // The branch of the user who made it (useBranchName in pages/Admin/api.ts).
  branchId: number
  createdBy: string | null
  creator: Person | null
  createdAt: string
  modifiedBy: string | null
  modifiedAt: string | null
  isDeleted: boolean
}

export interface StockTransferItem {
  id: number
  lineNo: number
  productId: string
  product: { sku: string; title: string; imageUrl: string | null; trackingType: TrackingType }
  quantity: number
  sentQuantity: number
  // In transit = sentQuantity − receivedQuantity.
  receivedQuantity: number
  // A line that moves a finalized invoice's committed stock (its delivery note not yet issued): the goods stay sold to
  // that invoice the whole way.
  invoiceId: number | null
  invoice: { id: number; invoiceNumber: string | null } | null
  // The units sent on this line, with the shipment and receipt of each (receiptId null while in transit).
  serialItems: { serialItemId: number; serialItem: { serialNumber: string }; shipmentId: number; receiptId: number | null }[]
}

// A shipment or a receipt: who sent or received it (creator), when, and how many of each line.
interface Batch {
  id: number
  remarks: string | null
  items: { id: number; stockTransferItemId: number; quantity: number }[]
  creator: Person | null
  createdAt: string
}

export interface StockTransfer extends StockTransferSummary {
  items: StockTransferItem[]
  shipments: (Batch & { shipmentNo: number })[]
  receipts: (Batch & { receiptNo: number })[]
  canceller: Person | null
  approvals: Approval[]
}

export interface StockTransferItemInput {
  productId: string
  quantity: number
  invoiceId: number | null
}

export interface NewStockTransfer {
  fromWarehouseId: number
  toWarehouseId: number
  remarks: string | null
  // In display order. On update, replaces every line.
  items: StockTransferItemInput[]
}

export type StockTransferUpdate = Partial<NewStockTransfer> & { id: number }

// A shipment or a receipt: per line how many now, and for a serial product one serial (or accessory serial) per unit.
export interface BatchInput {
  id: number
  remarks: string | null
  items: { stockTransferItemId: number; quantity: number; serialNumbers: string[] }[]
}

// What is left to do on a line.
export const toSend = (item: StockTransferItem) => item.quantity - item.sentQuantity
export const inTransit = (item: StockTransferItem) => item.sentQuantity - item.receivedQuantity

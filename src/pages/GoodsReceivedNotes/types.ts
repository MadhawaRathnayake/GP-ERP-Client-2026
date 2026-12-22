import type { DocumentSupplier } from "@/pages/InternalRequisitions/types"
import type { TrackingType } from "@/pages/Products/types"
import type { PurchaseOrderStatus } from "@/pages/MoneyDocuments/PurchaseOrders/types"

// Mirrors GoodsReceivedNoteStatus in GP-ERP-Server/prisma/schema.prisma. A draft holds entered deliveries with nothing in
// stock; marking it partially completed puts them into stock (still editable); completed and completedIncomplete (with a
// reason) are final. Only a draft can be cancelled: goods that went into stock are corrected by a return, not a cancel.
export type GoodsReceivedNoteStatus = "draft" | "partiallyCompleted" | "completed" | "completedIncomplete" | "cancelled"

export const statusLabels: Record<GoodsReceivedNoteStatus, string> = {
  draft: "Draft",
  partiallyCompleted: "Partially completed",
  completed: "Completed",
  completedIncomplete: "Completed (incomplete delivery)",
  cancelled: "Cancelled",
}

// Deliveries can be entered and edited until it is completed or cancelled.
export const isReceiving = (status: GoodsReceivedNoteStatus) => status === "draft" || status === "partiallyCompleted"

// "Short −2", "Excess +3", or "" when what arrived matches the order.
export function balanceLabel(item: { shortQuantity: number; excessQuantity: number }) {
  if (item.shortQuantity > 0) return `Short −${item.shortQuantity}`
  if (item.excessQuantity > 0) return `Excess +${item.excessQuantity}`
  return ""
}

interface Person {
  id: string
  name: string
}

export interface GoodsReceivedNoteSummary {
  id: number
  // "GR26DEC01000001"; GRNs made before keep "GPGRN-0001", …
  grnNumber: string
  internalRequisitionId: number
  // Its purchase order, for a local IR.
  internalRequisition: {
    id: number
    internalRequisitionNumber: string
    isInternational: boolean
    purchaseOrder: { id: number; purchaseOrderNumber: string } | null
  }
  supplierId: string
  supplier: Person & { code: string }
  status: GoodsReceivedNoteStatus
  // Oldest first; dates are "YYYY-MM-DD".
  deliveries: { deliveryNo: number; receivedDate: string; supplierInvoiceNumber: string | null }[]
  // The branch of the user who made it (useBranchName in pages/Admin/api.ts).
  branchId: number
  // Prepared by.
  createdBy: string | null
  creator: Person | null
  createdAt: string
  modifiedBy: string | null
  modifiedAt: string | null
  isDeleted: boolean
}

// One line per line of the order.
export interface GoodsReceivedNoteItem {
  id: number
  lineNo: number
  productId: string
  product: { sku: string; title: string; imageUrl: string | null; trackingType: TrackingType }
  orderedQuantity: number
  // Entered over every delivery, in stock or not yet.
  receivedQuantity: number
  // Of receivedQuantity, what is in stock.
  stockedQuantity: number
  // Worked out by the server; at most one is above 0.
  shortQuantity: number
  excessQuantity: number
  // Why more than ordered arrived; set whenever excessQuantity > 0.
  excessReason: string | null
  // Serial-tracked lines: units with a serial so far, and how many in stock still have none (both 0 for counted lines).
  serialsEntered: number
  serialsMissing: number
}

// One batch of goods that arrived (e.g. one container).
export interface GoodsReceivedNoteDelivery {
  id: number
  deliveryNo: number
  receivedDate: string
  supplierInvoiceNumber: string | null
  remarks: string | null
  // Recorded in the old system: already in stock there, so its units aren't asked for serials (serialsMissing leaves
  // them out), and it can't be edited.
  isImported: boolean
  // When its goods went into stock; null while it is only entered.
  stockedAt: string | null
  // Where the goods arrived (useWarehouseName gives its name).
  warehouseId: number
  items: { productId: string; product: { sku: string; title: string }; quantity: number; remarks: string | null }[]
  creator: Person | null
  createdAt: string
}

export interface GoodsReceivedNote extends Omit<GoodsReceivedNoteSummary, "supplier" | "deliveries"> {
  supplier: DocumentSupplier
  items: GoodsReceivedNoteItem[]
  deliveries: GoodsReceivedNoteDelivery[]
  // A serial-tracked line has fewer serials than it has in stock (optional, blocks nothing).
  missesSerials: boolean
  // Why it was completed with goods still short (completedIncomplete only).
  incompleteReason: string | null
  cancelReason: string | null
  canceller: Person | null
  cancelledAt: string | null
}

// What an IR's order (its purchase order, or the IR itself when international) has received on its GRN.
export interface OrderReceipt {
  internalRequisitionId: number
  internalRequisitionNumber: string
  isInternational: boolean
  purchaseOrder: { id: number; purchaseOrderNumber: string; status: PurchaseOrderStatus } | null
  supplier: Person & { code: string }
  // In the order's line order.
  lines: {
    productId: string
    product: { sku: string; title: string; imageUrl: string | null; trackingType: TrackingType }
    orderedQuantity: number
    // Entered so far on the order's GRN.
    receivedQuantity: number
  }[]
  // The order's GRN, once it is created.
  goodsReceivedNote: { id: number; grnNumber: string; status: GoodsReceivedNoteStatus } | null
  // Why the order's GRN can't be created now; null when it can.
  blockedReason: string | null
}

export interface DeliveryFields {
  // Where the goods arrived; they go into its stock when the GRN is marked partially completed or completed.
  warehouseId: number
  receivedDate: string
  supplierInvoiceNumber: string | null
  remarks: string | null
  // What came of each product; 0 for what didn't. excessReason: required once a line's total goes over its ordered
  // quantity.
  items: { productId: string; quantity: number; remarks: string | null; excessReason?: string }[]
}

// What a GRN is made from: an approved purchase order, or an approved international IR.
export interface GoodsReceivedNoteSource {
  document: "purchase-orders" | "internal-requisitions"
  id: number
}

import type { LifecycleStepState } from "@/components/LifecycleBar"
import type { GoodsReceivedNoteStatus } from "@/pages/GoodsReceivedNotes/types"
import type { InternalRequisitionStatus } from "@/pages/InternalRequisitions/types"
import type { PurchaseOrderStatus } from "@/pages/MoneyDocuments/PurchaseOrders/types"

// A procurement order: an internal requisition with its purchase order (local only) and GRN, read from
// GET /procurement-orders. Its id and number are the requisition's. The server works out the stage and the steps; the
// wording is here.
export type ProcurementStage =
  | "requisitionPending"
  | "requisitionRejected"
  | "requisitionCancelled"
  | "requisitionApproved"
  | "purchaseOrderPending"
  | "purchaseOrderRejected"
  | "purchaseOrderCancelled"
  | "purchaseOrderApproved"
  | "cancelledAfterApproval"
  | "goodsReceivedNoteDraft"
  | "goodsReceivedNoteCancelled"
  | "partiallyReceived"
  | "completed"
  | "completedIncomplete"

export const stageLabels: Record<ProcurementStage, string> = {
  requisitionPending: "Requisition awaiting approval",
  requisitionRejected: "Requisition rejected",
  requisitionCancelled: "Requisition cancelled",
  requisitionApproved: "Requisition approved",
  purchaseOrderPending: "Purchase order awaiting approval",
  purchaseOrderRejected: "Purchase order rejected",
  purchaseOrderCancelled: "Purchase order cancelled",
  purchaseOrderApproved: "Purchase order approved",
  cancelledAfterApproval: "Cancelled after approval",
  goodsReceivedNoteDraft: "Draft GRN",
  goodsReceivedNoteCancelled: "GRN cancelled",
  partiallyReceived: "Partly received",
  completed: "Completed",
  completedIncomplete: "Completed (incomplete delivery)",
}

// An Approved or PO approved step is left out by the server when that document was approved automatically.
export type ProcurementStepKey = "requisition" | "approved" | "purchaseOrder" | "poApproved" | "goodsReceivedNote" | "receiving" | "completed"

export const stepLabels: Record<ProcurementStepKey, string> = {
  requisition: "Requisition",
  approved: "Approved",
  purchaseOrder: "Purchase order",
  poApproved: "PO approved",
  goodsReceivedNote: "GRN created",
  receiving: "Receiving",
  completed: "Completed",
}

export interface ProcurementStep {
  key: ProcurementStepKey
  state: LifecycleStepState
  at: string | null
  by: string | null
}

// The steps as <LifecycleBar /> draws them.
export const withStepLabels = (steps: ProcurementStep[]) => steps.map((step) => ({ ...step, label: stepLabels[step.key] }))

// Every step an order can go through, in order: the overview table's step columns.
export const stepSlots = Object.entries(stepLabels).map(([key, label]) => ({ key, label }))

export type ProcurementOrderSort = "requisition" | "purchaseOrder" | "receipt"
export type ProcurementOrderShow = "all" | "ordered" | "received"

export const sortLabels: Record<ProcurementOrderSort, string> = {
  requisition: "Newest requisition",
  purchaseOrder: "Purchase order date",
  receipt: "Last received",
}

export const showLabels: Record<ProcurementOrderShow, string> = {
  all: "All orders",
  ordered: "With purchase order",
  received: "Goods received",
}

export interface ProcurementOrderQuery {
  q: string
  sort: ProcurementOrderSort
  show: ProcurementOrderShow
  page: number
  limit: number
  // Only the orders whose requisition was made at this branch; undefined = every branch.
  branch: number | undefined
}

interface Person {
  id: string
  name: string
}

export interface ProcurementOrderSummary {
  // The requisition's id and number.
  id: number
  orderNumber: string
  status: InternalRequisitionStatus
  isInternational: boolean
  createdAt: string
  // The requisition's branch.
  branchId: number
  eta: string | null
  // The purchase order's supplier, else the requisition's.
  supplier: Person & { code: string }
  purchaseOrder: {
    id: number
    purchaseOrderNumber: string
    purchaseOrderDate: string
    status: PurchaseOrderStatus
    grandTotal: number
  } | null
  goodsReceivedNote: { id: number; grnNumber: string; status: GoodsReceivedNoteStatus } | null
  supplierInvoiceNumbers: string[]
  quantities: { ordered: number; received: number; outstanding: number }
  lastReceivedDate: string | null
  stage: ProcurementStage
  steps: ProcurementStep[]
}

export interface ProcurementOrderPage {
  data: ProcurementOrderSummary[]
  total: number
}

export interface ProcurementApproval {
  document: "requisition" | "purchaseOrder"
  decision: "approved" | "rejected"
  isAutomatic: boolean
  reason: string | null
  createdAt: string
  creator: Person | null
}

export interface ProcurementDelivery {
  deliveryNo: number
  receivedDate: string
  supplierInvoiceNumber: string | null
  remarks: string | null
  isImported: boolean
  createdAt: string
  creator: Person | null
}

export interface ProcurementLine {
  lineNo: number
  productId: string
  sku: string
  title: string
  orderedQuantity: number
  receivedQuantity: number
  outstandingQuantity: number
  // Purchase order lines only.
  unitPrice: number | null
  lineTotal: number | null
}

export interface ProcurementOrder extends Omit<ProcurementOrderSummary, "purchaseOrder"> {
  creator: Person | null
  cancelReason: string | null
  cancelledAt: string | null
  purchaseOrder:
    | (NonNullable<ProcurementOrderSummary["purchaseOrder"]> & {
        supplier: Person & { code: string }
        comments: string | null
        remarks: string | null
        subtotal: number
        discountTotal: number
        taxTotal: number
        createdAt: string
        creator: Person | null
        cancelReason: string | null
        cancelledAt: string | null
      })
    | null
  // Oldest first.
  approvals: ProcurementApproval[]
  deliveries: ProcurementDelivery[]
  lines: ProcurementLine[]
  linesFrom: "purchaseOrder" | "requisition"
}

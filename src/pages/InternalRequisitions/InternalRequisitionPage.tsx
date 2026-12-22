import { BanIcon, CheckIcon, PencilIcon, ShoppingCartIcon, XIcon } from "lucide-react"
import { type ReactNode } from "react"
import { Link, useParams } from "react-router-dom"
import { company } from "@/app/company"
import { useCan } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { ApprovalHistory } from "@/components/ApprovalHistory"
import { ReasonButton } from "@/components/ReasonButton"
import { DetailSkeleton } from "@/components/DetailCard"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, PdfButtons, TopBarButton } from "@/components/TopBarButton"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { useBranchName } from "@/pages/Admin/api"
import { useAddressCountry } from "@/app/countries"
import { PurchaseOrderStatusLabel } from "@/pages/MoneyDocuments/PurchaseOrders/PurchaseOrderStatus"
import { ProductThumbnail } from "@/pages/Products/ProductPicker"
import { isCancelled as isCancelledOrder } from "@/pages/MoneyDocuments/PurchaseOrders/types"
import { useOrderReceipt } from "@/pages/GoodsReceivedNotes/api"
import { GoodsReceivedNoteStatusLabel } from "@/pages/GoodsReceivedNotes/GoodsReceivedNotesPage"
import { CreateGoodsReceivedNoteButtons, OrderReceiptSection } from "@/pages/GoodsReceivedNotes/OrderReceiptSection"
import { ConfirmButton } from "@/components/ConfirmButton"
import {
  useApproveInternalRequisition,
  useCancelInternalRequisition,
  useInternalRequisition,
  useRejectInternalRequisition,
} from "./api"
import { InternalRequisitionProgress, InternalRequisitionStatusLabel } from "./InternalRequisitionsPage"
import { isCancelled, isEditable, supplierAddress, supplierTelephone, type InternalRequisition, type InternalRequisitionStatus } from "./types"

// Same colours as the status progress bar.
function statusBand(status: InternalRequisitionStatus) {
  if (isCancelled(status) || status === "rejected") return "bg-destructive"
  if (status === "poCreated" || status === "grnCreated") return "bg-status-done"
  if (status === "approved") return "bg-status-confirmed"
  return "bg-status-open"
}

// Cancelling never reaches the IR's PO or GRN: the one made from it is cancelled first (the server refuses otherwise).
// Only a draft GRN can be cancelled; goods that were received are corrected by a supplier return (not built yet).
function cancelBlockedReason({ purchaseOrder, goodsReceivedNotes }: InternalRequisition) {
  const note = goodsReceivedNotes.find((row) => row.status !== "cancelled")
  if (purchaseOrder && !isCancelledOrder(purchaseOrder.status)) return `Cancel purchase order ${purchaseOrder.purchaseOrderNumber} first.`
  if (note?.status === "draft") return `Cancel GRN ${note.grnNumber} first.`
  if (note) return `GRN ${note.grnNumber} has received goods, so this can't be cancelled. That needs a supplier return (not built yet).`
  return null
}

const backCardClass = "absolute inset-x-0 top-0 h-14 overflow-hidden rounded-2xl shadow-md shadow-primary/20"
const backCardFadeClass = "h-full bg-linear-to-r from-transparent via-card/35 to-card/70"
const glassCardClass =
  "relative gap-0 overflow-hidden border-white/60 bg-card/75 py-0 shadow-2xl shadow-primary/15 inset-shadow-sm inset-shadow-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-card/70 dark:shadow-black/40 dark:inset-shadow-white/10"
const glassEdgeClass =
  "pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent"

export function InternalRequisitionPage() {
  const { id = "" } = useParams()
  const addressCountry = useAddressCountry()
  const can = useCan()
  const format = useFormat()
  const { data: requisition, isPending, isError, error } = useInternalRequisition(id)
  const branchName = useBranchName(requisition?.branchId)
  const approve = useApproveInternalRequisition()
  const reject = useRejectInternalRequisition()
  const cancel = useCancelInternalRequisition()

  // An approved international IR gets its GRN; from then on the GRN holds what was received. A local IR's goods are
  // received on its purchase order.
  const canViewReceipt =
    can("GOODS_RECEIVED_NOTES.VIEW") && requisition?.isInternational === true && (requisition.status === "approved" || requisition.status === "grnCreated")
  const receipt = useOrderReceipt(id, canViewReceipt)

  if (isPending || isError) {
    return (
      <div className="space-y-4">
        <TopBarActions>
          <BackButton to="/internal-requisitions" label="Internal requisitions" />
        </TopBarActions>
        {isPending ? <DetailSkeleton label="Loading internal requisition" /> : <QueryError error={error} />}
      </div>
    )
  }

  const { status, internalRequisitionNumber: number, supplier } = requisition

  // Who did it and when, e.g. "9 Nov 2026, 10:15 by Nimal".
  const when = (at: string | null, by: { name: string } | null) => (at ? `${format.dateTime(at)}${by ? ` by ${by.name}` : ""}` : "")

  const cancelBlocked = cancelBlockedReason(requisition)

  const info: [string, string][] = [
    ["Date", format.date(requisition.createdAt)],
    ["IR No.", number],
    ["Supplier Code", supplier.code],
    ["Supplier VAT No.", supplier.vatNumber ?? "-"],
    ["Created by", requisition.creator?.name ?? "-"],
    ["ETA", requisition.eta ? format.date(requisition.eta) : "-"],
    ["Type", requisition.isInternational ? "International" : "Local"],
  ]

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <TopBarActions>
        <BackButton to="/internal-requisitions" label="Internal requisitions" />
        {/* A local IR is approved by saving its purchase order, on the purchase order form. */}
        {!requisition.isInternational &&
          (status === "pending" ? can("INTERNAL_REQUISITIONS.APPROVE") : status === "approved" && !requisition.purchaseOrder) &&
          can("PURCHASE_ORDERS.CREATE") && (
            <TopBarButton
              tone="main"
              to={`/purchase-orders/create?internalRequisitionId=${requisition.id}`}
              icon={status === "pending" ? CheckIcon : ShoppingCartIcon}
              label={status === "pending" ? "Approve & create purchase order" : "Create purchase order"}
            />
          )}
        {/* A local IR's goods are received on its purchase order, which has this button. */}
        {canViewReceipt && <CreateGoodsReceivedNoteButtons receipt={receipt.data} />}
        {requisition.isInternational && status === "pending" && can("INTERNAL_REQUISITIONS.APPROVE") && (
          <ConfirmButton
            icon={CheckIcon}
            label="Approve"
            primary
            title={`Approve ${number}?`}
            description="It can't be edited after this."
            pending={approve.isPending}
            onConfirm={(close) => approve.mutate(requisition.id, { onSuccess: close })}
          />
        )}
        {status === "pending" && can("INTERNAL_REQUISITIONS.REJECT") && (
          <ReasonButton
            icon={XIcon}
            label="Reject"
            title={`Reject ${number}?`}
            description="It goes back to whoever can edit it, who can change it and submit it again."
            destructive
            pending={reject.isPending}
            onConfirm={(reason, close) => reject.mutate({ id: requisition.id, reason }, { onSuccess: close })}
          />
        )}
        {/* The server refuses, with the reason, while its PO or GRN is alive. */}
        {!isCancelled(status) && can("INTERNAL_REQUISITIONS.CANCEL") && cancelBlocked && (
          <span title={cancelBlocked}>
            <TopBarButton tone="danger" icon={BanIcon} label="Cancel IR" disabled />
          </span>
        )}
        {!isCancelled(status) && can("INTERNAL_REQUISITIONS.CANCEL") && !cancelBlocked && (
          <ReasonButton
            icon={BanIcon}
            label="Cancel IR"
            title={`Cancel ${number}?`}
            description="This can't be undone."
            destructive
            pending={cancel.isPending}
            onConfirm={(reason, close) => cancel.mutate({ id: requisition.id, reason }, { onSuccess: close })}
          />
        )}
        {isEditable(status) && can("INTERNAL_REQUISITIONS.EDIT") && (
          <TopBarButton to={`/internal-requisitions/${requisition.id}/edit`} icon={PencilIcon} label={status === "rejected" ? "Edit & resubmit" : "Edit"} />
        )}
        <PdfButtons
          fileName={`${requisition.internalRequisitionNumber}.pdf`}
          document={() =>
            import("./InternalRequisitionDocument").then((module) =>
              <module.InternalRequisitionDocument requisition={requisition} countryName={addressCountry(requisition.supplier.country)} />,
            )
          }
        />
      </TopBarActions>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Internal requisition {number}</h1>
        <div className="w-full max-w-md">
          <InternalRequisitionProgress status={status} approvedAutomatically={requisition.approvedAutomatically} />
        </div>
      </div>
      <div className="relative pt-3">
        <div aria-hidden className={cn(backCardClass, statusBand(status))}>
          <div className={backCardFadeClass} />
        </div>
        <Card className={glassCardClass}>
          <div className={glassEdgeClass} />
          <div className="flex flex-col gap-6 p-5 text-sm sm:p-8">
            {/* Letterhead, as on the printed IR: the logo and the supplier on the left, the IR's details on the right. */}
            <img src="/document-logo.png" alt={company.name} className="w-48 sm:w-60" />
            <div className="flex flex-col gap-6 sm:flex-row sm:justify-between">
              <div className="space-y-5">
                <address className="text-xs leading-relaxed not-italic text-muted-foreground">
                  {company.street}
                  <br />
                  {company.city}, {company.country}
                  <br />
                  {company.phones}
                  <br />
                  {company.email} / {company.website}
                </address>
                <div>
                  <p className="mb-1.5 text-xs text-muted-foreground">Supplier:</p>
                  <div className="max-w-sm rounded-md border border-foreground/60 px-3 py-2.5 text-xs leading-relaxed">
                    {can("SUPPLIERS.VIEW") ? (
                      <Link to={`/suppliers/${requisition.supplierId}`} className="font-medium text-primary hover:underline">
                        {supplier.name}
                      </Link>
                    ) : (
                      <p className="font-medium">{supplier.name}</p>
                    )}
                    {supplierAddress(supplier, addressCountry(supplier.country)) && <p>{supplierAddress(supplier, addressCountry(supplier.country))}</p>}
                    {supplier.email && <p>{supplier.email}</p>}
                    {supplier.phones.length > 0 && <p>{supplierTelephone(supplier)}</p>}
                  </div>
                </div>
              </div>
              <div className="sm:w-64">
                <h2 className="mb-2 text-base font-semibold tracking-wide">INTERNAL REQUISITION</h2>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
                  {info.map(([label, value]) => (
                    <div key={label} className="contents">
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd className="text-right">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
            {/* Lines, as on the printed IR. Only this table scrolls sideways on a phone. */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[36rem] border-y text-xs">
                <thead className="border-b font-semibold">
                  <tr className="[&>th]:px-2 [&>th]:py-3 [&>th]:text-center">
                    <th className="w-10">#</th>
                    <th>Item Description</th>
                    <th>Image</th>
                    <th>Order Qty</th>
                    <th>Available Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {requisition.items.map((item) => (
                    <tr key={item.id} className="border-b last:border-b-0 [&>td]:px-2 [&>td]:py-3 [&>td]:text-center">
                      <td>{item.lineNo}</td>
                      <td className="text-left! leading-relaxed">
                        {item.product.title}
                        <span className="block text-muted-foreground">{item.product.sku}</span>
                      </td>
                      <td>
                        <span className="inline-flex justify-center">
                          <ProductThumbnail src={item.product.imageUrl} alt={item.product.title} />
                        </span>
                      </td>
                      <td className="font-medium tabular-nums">{item.quantity}</td>
                      <td className="tabular-nums">{item.stockInHand}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">Available qty is as it was when the IR was saved.</p>
          </div>
        </Card>
      </div>
      {/* What the printed IR leaves out: for staff. */}
      <Card className="gap-0 p-5 text-sm shadow-card">
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          <Info label="Status">
            <InternalRequisitionStatusLabel status={status} />
          </Info>
          {!requisition.isInternational && (
            <Info label="Purchase order">
              {requisition.purchaseOrder ? (
                <>
                  {can("PURCHASE_ORDERS.VIEW") ? (
                    <Link to={`/purchase-orders/${requisition.purchaseOrder.id}`} className="text-primary hover:underline">
                      {requisition.purchaseOrder.purchaseOrderNumber}
                    </Link>
                  ) : (
                    requisition.purchaseOrder.purchaseOrderNumber
                  )}{" "}
                  (<PurchaseOrderStatusLabel status={requisition.purchaseOrder.status} />)
                </>
              ) : (
                "Not created yet"
              )}
            </Info>
          )}
          {requisition.isInternational && (
            <Info label="GRN">
              {requisition.goodsReceivedNotes.map((note) => (
                <span key={note.id}>
                  {can("GOODS_RECEIVED_NOTES.VIEW") ? (
                    <Link to={`/goods-received-notes/${note.id}`} className="text-primary hover:underline">
                      {note.grnNumber}
                    </Link>
                  ) : (
                    note.grnNumber
                  )}{" "}
                  (<GoodsReceivedNoteStatusLabel status={note.status} />)
                </span>
              ))}
              {requisition.goodsReceivedNotes.length === 0 && "Not created yet"}
            </Info>
          )}
          <Info label="Branch">{branchName}</Info>
          <Info label="Created">{when(requisition.createdAt, requisition.creator)}</Info>
          {isCancelled(status) && (
            <>
              <Info label="Cancelled">{when(requisition.cancelledAt, requisition.canceller)}</Info>
              <Info label="Reason for cancelling">{requisition.cancelReason}</Info>
            </>
          )}
        </dl>
      </Card>
      {/* A local IR's goods are received on its purchase order, which shows them. */}
      {canViewReceipt && <OrderReceiptSection internalRequisitionId={requisition.id} />}
      <ApprovalHistory approvals={requisition.approvals} />
    </div>
  )
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words whitespace-pre-line">{children || "-"}</dd>
    </div>
  )
}

import { BanIcon, CheckIcon, PackageOpenIcon, PencilIcon, XIcon } from "lucide-react"
import { type ReactNode } from "react"
import { Link, useParams } from "react-router-dom"
import { company } from "@/app/company"
import { useCan } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { DetailSkeleton } from "@/components/DetailCard"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, PdfButtons, TopBarButton } from "@/components/TopBarButton"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { useBranchName } from "@/pages/Admin/api"
import { useAddressCountry } from "@/app/countries"
import { ApprovalHistory } from "@/components/ApprovalHistory"
import { ReasonButton } from "@/components/ReasonButton"
import { supplierAddress, supplierTelephone } from "@/pages/InternalRequisitions/types"
import { ProductThumbnail } from "@/pages/Products/ProductPicker"
import { useOrderReceipt } from "@/pages/GoodsReceivedNotes/api"
import { CreateGoodsReceivedNoteButtons, OrderReceiptSection } from "@/pages/GoodsReceivedNotes/OrderReceiptSection"
import { ConfirmButton } from "@/components/ConfirmButton"
import { useApprovePurchaseOrder, useCancelPurchaseOrder, usePurchaseOrder, useRejectPurchaseOrder } from "./api"
import { PurchaseOrderProgress, PurchaseOrderStatusLabel } from "./PurchaseOrderStatus"
import { deliverTo, isCancelled, isEditable, isPrintable, type PurchaseOrderItem, type PurchaseOrderStatus } from "./types"

// Same colours as the status progress bar.
function statusBand(status: PurchaseOrderStatus) {
  if (isCancelled(status) || status === "rejected") return "bg-destructive"
  if (status === "grnCreated") return "bg-status-done"
  if (status === "approved") return "bg-status-confirmed"
  return "bg-status-open"
}

const backCardClass = "absolute inset-x-0 top-0 h-14 overflow-hidden rounded-2xl shadow-md shadow-primary/20"
const backCardFadeClass = "h-full bg-linear-to-r from-transparent via-card/35 to-card/70"
const glassCardClass =
  "relative gap-0 overflow-hidden border-white/60 bg-card/75 py-0 shadow-2xl shadow-primary/15 inset-shadow-sm inset-shadow-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-card/70 dark:shadow-black/40 dark:inset-shadow-white/10"
const glassEdgeClass =
  "pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent"

// "10%", "Rs 500.00" or "—", as entered.
function discountLabel(item: PurchaseOrderItem, money: (value: number) => string) {
  if (item.discountType === "percentage") return `${item.discountValue}%`
  if (item.discountType === "fixed") return money(item.discountValue)
  return "—"
}

export function PurchaseOrderPage() {
  const { id = "" } = useParams()
  const addressCountry = useAddressCountry()
  const can = useCan()
  const format = useFormat()
  const { data: order, isPending, isError, error } = usePurchaseOrder(id)
  const branchName = useBranchName(order?.branchId)
  const approve = useApprovePurchaseOrder()
  const reject = useRejectPurchaseOrder()
  const cancel = useCancelPurchaseOrder()
  // An approved PO gets its GRN; from then on the GRN holds what was received.
  const showsReceipt = can("GOODS_RECEIVED_NOTES.VIEW") && (order?.status === "approved" || order?.status === "grnCreated")
  const receipt = useOrderReceipt(String(order?.internalRequisitionId), showsReceipt)

  if (isPending || isError) {
    return (
      <div className="space-y-4">
        <TopBarActions>
          <BackButton to="/purchase-orders" label="Purchase orders" />
        </TopBarActions>
        {isPending ? <DetailSkeleton label="Loading purchase order" /> : <QueryError error={error} />}
      </div>
    )
  }

  const { status, purchaseOrderNumber: number, supplier } = order

  const irNumber = order.internalRequisition.internalRequisitionNumber

  // Who did it and when, e.g. "9 Nov 2026, 10:15 by Nimal".
  const when = (at: string | null, by: { name: string } | null) =>
    at ? `${format.dateTime(at)}${by ? ` by ${by.name}` : ""}` : ""

  const vatRate = order.items[0]?.taxRate ?? 0

  const receivedNote = receipt.data?.goodsReceivedNote

  const liveNote = receivedNote && receivedNote.status !== "cancelled" ? receivedNote : undefined

  // Only a draft GRN can be cancelled; goods that were received are corrected by a supplier return (not built yet).
  const cancelBlocked = !liveNote
    ? null
    : liveNote.status === "draft"
      ? `Cancel GRN ${liveNote.grnNumber} first.`
      : `GRN ${liveNote.grnNumber} has received goods, so this can't be cancelled. That needs a supplier return (not built yet).`

  const info: [string, ReactNode][] = [
    ["Date", format.date(order.purchaseOrderDate)],
    ["PO No.", number],
    [
      "IR No.",
      can("INTERNAL_REQUISITIONS.VIEW") ? (
        <Link to={`/internal-requisitions/${order.internalRequisitionId}`} className="text-primary hover:underline">
          {irNumber}
        </Link>
      ) : (
        irNumber
      ),
    ],
    ["Supplier Code", supplier.code],
    ["Supplier VAT No.", supplier.vatNumber ?? "-"],
  ]

  const totals: [string, number][] = [
    ["Subtotal", order.subtotal],
    ["Discount", -order.discountTotal],
    [`VAT (${vatRate}%)`, order.taxTotal],
  ]

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <TopBarActions>
        <BackButton to="/purchase-orders" label="Purchase orders" />
        <CreateGoodsReceivedNoteButtons receipt={receipt.data} />
        {status === "pending" && can("PURCHASE_ORDERS.APPROVE") && (
          <ConfirmButton
            icon={CheckIcon}
            label="Approve"
            primary
            title={`Approve ${number}?`}
            description="It can't be edited after this."
            pending={approve.isPending}
            onConfirm={(close) => approve.mutate(order.id, { onSuccess: close })}
          />
        )}
        {status === "pending" && can("PURCHASE_ORDERS.REJECT") && (
          <ReasonButton
            icon={XIcon}
            label="Reject"
            title={`Reject ${number}?`}
            description="It goes back to whoever can edit it, who can change it and submit it again."
            destructive
            pending={reject.isPending}
            onConfirm={(reason, close) => reject.mutate({ id: order.id, reason }, { onSuccess: close })}
          />
        )}
        {/* The server refuses too while its GRN is alive. */}
        {!isCancelled(status) && can("PURCHASE_ORDERS.CANCEL") && cancelBlocked && (
          <span title={cancelBlocked}>
            <TopBarButton tone="danger" icon={BanIcon} label="Cancel PO" disabled />
          </span>
        )}
        {!isCancelled(status) && can("PURCHASE_ORDERS.CANCEL") && liveNote?.status === "draft" && (
          <TopBarButton to={`/goods-received-notes/${liveNote.id}`} icon={PackageOpenIcon} label={`Open ${liveNote.grnNumber}`} />
        )}
        {!isCancelled(status) && can("PURCHASE_ORDERS.CANCEL") && !cancelBlocked && (
          <ReasonButton
            icon={BanIcon}
            label="Cancel PO"
            title={`Cancel ${number}?`}
            description={
              receivedNote?.status === "cancelled"
                ? `Its GRN ${receivedNote.grnNumber} is cancelled. Internal requisition ${irNumber} stays as it is: cancel it too if it's no longer needed. This can't be undone.`
                : `Internal requisition ${irNumber} stays as it is: cancel it too if it's no longer needed. This can't be undone.`
            }
            destructive
            pending={cancel.isPending}
            onConfirm={(reason, close) => cancel.mutate({ id: order.id, reason }, { onSuccess: close })}
          />
        )}
        {isEditable(status) && can("PURCHASE_ORDERS.EDIT") && (
          <TopBarButton to={`/purchase-orders/${order.id}/edit`} icon={PencilIcon} label={status === "rejected" ? "Edit & resubmit" : "Edit"} />
        )}
        {/* The printed PO says who approved it, so it's there once approved, as in the old system. */}
        {isPrintable(status) && (
          <PdfButtons
            fileName={`${order.purchaseOrderNumber}.pdf`}
            document={() =>
              import("./PurchaseOrderDocument").then((module) =>
                <module.PurchaseOrderDocument order={order} countryName={addressCountry(order.supplier.country)} />,
              )
            }
          />
        )}
      </TopBarActions>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Purchase order {number}</h1>
        <div className="w-full max-w-md">
          <PurchaseOrderProgress status={status} approvedAutomatically={order.approvedAutomatically} />
        </div>
      </div>
      <div className="relative pt-3">
        <div aria-hidden className={cn(backCardClass, statusBand(status))}>
          <div className={backCardFadeClass} />
        </div>
        <Card className={glassCardClass}>
          <div className={glassEdgeClass} />
          <div className="flex flex-col gap-6 p-5 text-sm sm:p-8">
            {/* Letterhead, as on the printed PO: the logo and the company on the left, the PO's details on the right. */}
            <img src="/document-logo.png" alt={company.name} className="w-48 sm:w-60" />
            <div className="flex flex-col gap-6 sm:flex-row sm:justify-between">
              <address className="text-xs leading-relaxed not-italic text-muted-foreground">
                {company.purchasingLetterhead.map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))}
              </address>
              <div className="sm:w-64">
                <h2 className="mb-2 text-base font-semibold tracking-wide">PURCHASE ORDER</h2>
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
            {/* As on the printed PO: the vendor on the left, where the goods go on the right. */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-1.5 text-xs text-muted-foreground">Vendor:</p>
                <div className="rounded-md border border-foreground/60 px-3 py-2.5 text-xs leading-relaxed">
                  {can("SUPPLIERS.VIEW") ? (
                    <Link to={`/suppliers/${order.supplierId}`} className="font-medium text-primary hover:underline">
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
              <div>
                <p className="mb-1.5 text-xs text-muted-foreground">Deliver To:</p>
                <div className="rounded-md border border-foreground/60 px-3 py-2.5 text-xs leading-relaxed">
                  {deliverTo.map((line, index) => (
                    <p key={line} className={cn(index === 0 && "font-medium")}>
                      {line}
                    </p>
                  ))}
                </div>
              </div>
            </div>
            {/* Lines, as on the printed PO. Only this table scrolls sideways on a phone. */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] border-y text-xs">
                <thead className="border-b font-semibold">
                  <tr className="[&>th]:px-2 [&>th]:py-3 [&>th]:text-center">
                    <th className="w-10">#</th>
                    <th>Item Description</th>
                    <th>Image</th>
                    <th>Qty.</th>
                    <th>Unit Price</th>
                    <th>Discount</th>
                    <th className="text-right!">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item) => (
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
                      <td className="tabular-nums">{item.quantity}</td>
                      <td className="tabular-nums">{format.money(item.unitPrice)}</td>
                      <td className="tabular-nums">{discountLabel(item, format.money)}</td>
                      <td className="text-right! tabular-nums">{format.money(item.subtotal - item.discountAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col gap-6 sm:flex-row sm:justify-between">
              <div className="max-w-md text-xs">
                <p className="mb-1.5 font-medium underline">Comments or Special Instructions:</p>
                <p className="whitespace-pre-line text-muted-foreground">{order.comments || "-"}</p>
              </div>
              <dl className="grid w-full max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-2 text-xs sm:ml-auto">
                {totals.map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className="text-right font-semibold uppercase">{label}</dt>
                    <dd className="text-right tabular-nums">{format.money(value)}</dd>
                  </div>
                ))}
                <dt className="border-t pt-2 text-right font-semibold uppercase">Total</dt>
                <dd className="border-t pt-2 text-right font-semibold tabular-nums">{format.money(order.grandTotal)}</dd>
              </dl>
            </div>
          </div>
        </Card>
      </div>
      {/* What the printed PO leaves out: for staff. */}
      <Card className="gap-0 p-5 text-sm shadow-card">
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          <Info label="Status">
            <PurchaseOrderStatusLabel status={status} />
          </Info>
          <Info label="Remarks">{order.remarks}</Info>
          <Info label="Branch">{branchName}</Info>
          <Info label="Created">{when(order.createdAt, order.creator)}</Info>
          {isCancelled(status) && (
            <>
              <Info label="Cancelled">{when(order.cancelledAt, order.canceller)}</Info>
              <Info label="Reason for cancelling">{order.cancelReason}</Info>
            </>
          )}
        </dl>
      </Card>
      {showsReceipt && <OrderReceiptSection internalRequisitionId={order.internalRequisitionId} />}
      <ApprovalHistory approvals={order.approvals} />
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

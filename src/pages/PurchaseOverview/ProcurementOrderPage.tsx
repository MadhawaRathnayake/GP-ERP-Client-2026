import {
  BadgeCheckIcon,
  BanknoteIcon,
  CalendarClockIcon,
  ClipboardListIcon,
  FingerprintIcon,
  PackageIcon,
  PackageOpenIcon,
  ScaleIcon,
  ShoppingCartIcon,
} from "lucide-react"
import { useParams } from "react-router-dom"

import { useFormat } from "@/app/settings"
import { DetailCard, DetailSkeleton, Field, StatTile } from "@/components/DetailCard"
import { DocumentLink } from "@/components/DocumentLink"
import { LifecycleBar } from "@/components/LifecycleBar"
import { QueryError } from "@/components/StatusView"
import { StatusPill, type PillTone } from "@/components/StatusPill"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton } from "@/components/TopBarButton"
import { Card } from "@/components/ui/card"
import { useBranchName } from "@/pages/Admin/api"
import { statusLabels as goodsReceivedNoteStatusLabels } from "@/pages/GoodsReceivedNotes/types"
import { statusLabels as requisitionStatusLabels } from "@/pages/InternalRequisitions/types"
import { isCancelled as isPurchaseOrderCancelled, statusLabels as purchaseOrderStatusLabels } from "@/pages/MoneyDocuments/PurchaseOrders/types"

import { useProcurementOrder } from "./api"
import { stageLabels, withStepLabels, type ProcurementOrder } from "./types"

// One procurement order with everything its documents say, from the requisition to the goods received. Read only: each
// document is changed on its own page.
export function ProcurementOrderPage() {
  const { id = "" } = useParams()
  const format = useFormat()
  const { data: order, isPending, isError, error } = useProcurementOrder(Number(id))
  const branchName = useBranchName(order?.branchId)

  if (isPending || isError) {
    return (
      <div className="mx-auto max-w-6xl">
        <TopBarActions>
          <BackButton to="/purchase-overview" label="Purchase overview" />
        </TopBarActions>
        {isPending ? <DetailSkeleton label="Loading order" /> : <QueryError error={error} />}
      </div>
    )
  }

  const { purchaseOrder, goodsReceivedNote, quantities } = order
  const when = (at: string | null, who: { name: string } | null) => at && [format.dateTime(at), who?.name].filter(Boolean).join(" · ")

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <TopBarActions>
        <BackButton to="/purchase-overview" label="Purchase overview" />
      </TopBarActions>

      {/* Profile: the requisition number and supplier, then the figures checked first. */}
      <Card className="gap-0 py-0 shadow-card">
        <div className="bg-linear-to-br from-primary/15 via-chart-2/8 to-chart-5/10 p-5 sm:p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-16 max-w-48 min-w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-chart-1/15 px-4 text-chart-1">
              <span className="text-[0.65rem] font-medium tracking-widest uppercase opacity-80">Order</span>
              <span className="max-w-full truncate font-mono text-lg font-semibold">{order.orderNumber}</span>
            </div>
            <div className="min-w-0 space-y-2">
              <h1 className="truncate text-2xl font-semibold tracking-tight">{order.supplier.name}</h1>
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusPill>{order.isInternational ? "International" : "Local"}</StatusPill>
                <StatusPill tone={stageTone(order)} dot>
                  {stageLabels[order.stage]}
                </StatusPill>
              </div>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-3 divide-x border-t">
          <StatTile
            icon={BanknoteIcon}
            tone="blue"
            label="Purchase order total"
            value={purchaseOrder ? format.money(purchaseOrder.grandTotal) : order.isInternational ? "Not needed" : "None yet"}
          />
          <StatTile icon={ScaleIcon} tone="teal" label="Received" value={`${quantities.received} of ${quantities.ordered}`} />
          <StatTile icon={CalendarClockIcon} tone="amber" label="ETA" value={order.eta ? format.date(order.eta) : "Not set"} />
        </div>
      </Card>

      <Card className="p-5 shadow-card sm:p-6">
        <LifecycleBar steps={withStepLabels(order.steps)} label={stageLabels[order.stage]} />
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <DetailCard title="Internal requisition" icon={ClipboardListIcon} tone="blue">
            <Field label="Number">
              <DocumentLink permission="INTERNAL_REQUISITIONS.VIEW" to={`/internal-requisitions/${order.id}`}>
                {order.orderNumber}
              </DocumentLink>
            </Field>
            <Field label="Status">{requisitionStatusLabels[order.status]}</Field>
            <Field label="Created">{when(order.createdAt, order.creator)}</Field>
            <Field label="ETA">{order.eta && format.date(order.eta)}</Field>
            {order.cancelledAt && (
              <Field label="Cancelled" wide>
                {format.dateTime(order.cancelledAt)}
                {order.cancelReason && <span className="block text-muted-foreground">{order.cancelReason}</span>}
              </Field>
            )}
          </DetailCard>

          <DetailCard title="Purchase order" icon={ShoppingCartIcon} tone="teal">
            {purchaseOrder ? (
              <>
                <Field label="Number">
                  <DocumentLink
                    permission="PURCHASE_ORDERS.VIEW"
                    to={`/purchase-orders/${purchaseOrder.id}`}
                    note={isPurchaseOrderCancelled(purchaseOrder.status) ? "cancelled" : undefined}
                  >
                    {purchaseOrder.purchaseOrderNumber}
                  </DocumentLink>
                </Field>
                <Field label="Status">{purchaseOrderStatusLabels[purchaseOrder.status]}</Field>
                <Field label="Date">{format.date(purchaseOrder.purchaseOrderDate)}</Field>
                <Field label="Supplier">{purchaseOrder.supplier.name}</Field>
                <Field label="Created">{when(purchaseOrder.createdAt, purchaseOrder.creator)}</Field>
                <Field label="Total">
                  {format.money(purchaseOrder.grandTotal)}
                  <span className="block text-xs text-muted-foreground">
                    {format.money(purchaseOrder.subtotal)} − {format.money(purchaseOrder.discountTotal)} discount +{" "}
                    {format.money(purchaseOrder.taxTotal)} VAT
                  </span>
                </Field>
                <Field label="Comments (printed)" wide>
                  {purchaseOrder.comments}
                </Field>
                <Field label="Remarks" wide>
                  {purchaseOrder.remarks}
                </Field>
                {purchaseOrder.cancelledAt && (
                  <Field label="Cancelled" wide>
                    {format.dateTime(purchaseOrder.cancelledAt)}
                    {purchaseOrder.cancelReason && <span className="block text-muted-foreground">{purchaseOrder.cancelReason}</span>}
                  </Field>
                )}
              </>
            ) : (
              <p className="text-muted-foreground sm:col-span-2">
                {order.isInternational ? "International requisitions have no purchase order." : "No purchase order yet."}
              </p>
            )}
          </DetailCard>

          <DetailCard title="Goods received" icon={PackageOpenIcon} tone="amber">
            {goodsReceivedNote ? (
              <>
                <Field label="GRN">
                  <DocumentLink permission="GOODS_RECEIVED_NOTES.VIEW" to={`/goods-received-notes/${goodsReceivedNote.id}`}>
                    {goodsReceivedNote.grnNumber}
                  </DocumentLink>
                </Field>
                <Field label="Status">{goodsReceivedNoteStatusLabels[goodsReceivedNote.status]}</Field>
                <Field label="Deliveries" wide>
                  <ol className="space-y-2">
                    {order.deliveries.map((delivery) => (
                      <li key={delivery.deliveryNo}>
                        <span className="font-medium">
                          #{delivery.deliveryNo} · {format.date(delivery.receivedDate)}
                        </span>
                        {delivery.supplierInvoiceNumber && (
                          <span className="text-muted-foreground"> · supplier invoice </span>
                        )}
                        {delivery.supplierInvoiceNumber && <span className="font-mono">{delivery.supplierInvoiceNumber}</span>}
                        <span className="block text-xs text-muted-foreground">
                          {delivery.isImported ? "Imported from the old system" : when(delivery.createdAt, delivery.creator)}
                          {delivery.remarks && ` · ${delivery.remarks}`}
                        </span>
                      </li>
                    ))}
                  </ol>
                </Field>
              </>
            ) : (
              <p className="text-muted-foreground sm:col-span-2">Nothing received yet.</p>
            )}
          </DetailCard>

          <LinesCard order={order} />
        </div>

        <div className="space-y-5">
          <DetailCard title="Approvals" icon={BadgeCheckIcon} tone="rose" single>
            {order.approvals.length > 0 ? (
              order.approvals.map((approval, index) => (
                <Field key={index} label={approval.document === "requisition" ? "Requisition" : "Purchase order"}>
                  <span className={approval.decision === "approved" ? "text-status-confirmed" : "text-destructive"}>
                    {approval.decision === "approved" ? "Approved" : "Rejected"}
                    {approval.isAutomatic && " automatically"}
                  </span>
                  <span className="block text-xs text-muted-foreground">{when(approval.createdAt, approval.creator)}</span>
                  {approval.reason && <span className="block text-sm">{approval.reason}</span>}
                </Field>
              ))
            ) : (
              <p className="text-muted-foreground">No decisions yet.</p>
            )}
          </DetailCard>
          <DetailCard title="Record" icon={FingerprintIcon} tone="violet" single>
            <Field label="Order number">
              <span className="font-mono">{order.orderNumber}</span>
            </Field>
            <Field label="Branch">{branchName}</Field>
            <Field label="Started">{format.dateTime(order.createdAt)}</Field>
          </DetailCard>
        </div>
      </div>
    </div>
  )
}

// The lines goods are received against, as name and amount, with how many have arrived.
function LinesCard({ order }: { order: ProcurementOrder }) {
  const format = useFormat()
  return (
    <DetailCard
      title={order.linesFrom === "purchaseOrder" ? "Products (purchase order)" : "Products (requisition)"}
      icon={PackageIcon}
      tone="violet"
      single
    >
      {order.lines.map((line) => (
        <div key={line.lineNo} className="flex items-start justify-between gap-4">
          <dt className="min-w-0">
            <span className="block">{line.title}</span>
            <span className="block text-xs text-muted-foreground">
              {line.sku} · ordered {line.orderedQuantity} · received {line.receivedQuantity}
              {line.outstandingQuantity > 0 && ` · ${line.outstandingQuantity} to come`}
            </span>
          </dt>
          <dd className="shrink-0 tabular-nums">
            {line.lineTotal !== null ? format.money(line.lineTotal) : `× ${line.orderedQuantity}`}
          </dd>
        </div>
      ))}
    </DetailCard>
  )
}

// Red once stopped, green when every step is done, blue while under way: the bar's own colours.
function stageTone(order: ProcurementOrder): PillTone {
  if (order.steps.some((step) => step.state === "stopped")) return "bad"
  if (order.steps.every((step) => step.state === "done")) return "good"
  return "info"
}

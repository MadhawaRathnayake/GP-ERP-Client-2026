import { BanIcon, CheckCheckIcon, CheckIcon, PackageCheckIcon, PencilIcon, PlusIcon, ScanBarcodeIcon } from "lucide-react"
import { type ReactNode } from "react"
import { Link, useParams } from "react-router-dom"
import { company } from "@/app/company"
import { useCan } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { ConfirmButton } from "@/components/ConfirmButton"
import { DetailSkeleton } from "@/components/DetailCard"
import { ReasonButton } from "@/components/ReasonButton"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, PdfButtons, TopBarButton } from "@/components/TopBarButton"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { useBranchName, useWarehouses } from "@/pages/Admin/api"
import { useAddressCountry } from "@/app/countries"
import { supplierAddress, supplierTelephone } from "@/pages/InternalRequisitions/types"
import { deliverTo } from "@/pages/MoneyDocuments/PurchaseOrders/types"
import { ProductThumbnail } from "@/pages/Products/ProductPicker"
import {
  useCancelGoodsReceivedNote,
  useCompleteGoodsReceivedNote,
  useCompleteIncompleteGoodsReceivedNote,
  useGoodsReceivedNote,
  useMarkPartiallyCompleted,
} from "./api"
import { GoodsReceivedNoteStatusLabel } from "./GoodsReceivedNotesPage"
import { balanceLabel, isReceiving, type GoodsReceivedNoteStatus } from "./types"

// Same colours as the status label.
function statusBand(status: GoodsReceivedNoteStatus) {
  if (status === "completed" || status === "completedIncomplete") return "bg-status-done"
  if (status === "cancelled") return "bg-destructive"
  if (status === "draft") return "bg-muted-foreground"
  return "bg-status-open"
}

const backCardClass = "absolute inset-x-0 top-0 h-14 overflow-hidden rounded-2xl shadow-md shadow-primary/20"
const backCardFadeClass = "h-full bg-linear-to-r from-transparent via-card/35 to-card/70"
const glassCardClass =
  "relative gap-0 overflow-hidden border-white/60 bg-card/75 py-0 shadow-2xl shadow-primary/15 inset-shadow-sm inset-shadow-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-card/70 dark:shadow-black/40 dark:inset-shadow-white/10"
const glassEdgeClass =
  "pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent"

// One order's GRN: every order line with what has arrived over its deliveries (short or excess), the serials still to
// add, and each delivery. While it is a draft or partially completed its deliveries are entered and edited, then it is
// marked partially completed (goods into stock) and completed. Only a draft is cancelled; there is no approval.
export function GoodsReceivedNotePage() {
  const { id = "" } = useParams()
  const addressCountry = useAddressCountry()
  const can = useCan()
  const format = useFormat()
  const { data: note, isPending, isError, error } = useGoodsReceivedNote(id)
  const branchName = useBranchName(note?.branchId)
  const { data: warehouses } = useWarehouses()
  const markPartiallyCompleted = useMarkPartiallyCompleted()
  const complete = useCompleteGoodsReceivedNote()
  const completeIncomplete = useCompleteIncompleteGoodsReceivedNote()
  const cancel = useCancelGoodsReceivedNote()

  if (isPending || isError) {
    return (
      <div className="space-y-4">
        <TopBarActions>
          <BackButton to="/goods-received-notes" label="Goods received notes" />
        </TopBarActions>
        {isPending ? <DetailSkeleton label="Loading GRN" /> : <QueryError error={error} />}
      </div>
    )
  }

  const { status, grnNumber: number, internalRequisition: requisition, supplier } = note

  const link = (permitted: boolean, to: string, label: string) =>
    permitted ? (
      <Link to={to} className="text-primary hover:underline">
        {label}
      </Link>
    ) : (
      label
    )

  const serialsMissing = note.items.reduce((total, item) => total + item.serialsMissing, 0)

  const canAddSerials = can("GOODS_RECEIVED_NOTES.ADD_SERIALS") && status !== "cancelled" && serialsMissing > 0

  const receiving = isReceiving(status)

  const canEdit = receiving && can("GOODS_RECEIVED_NOTES.EDIT")

  const canComplete = receiving && can("GOODS_RECEIVED_NOTES.COMPLETE")

  const hasEntered = note.deliveries.length > 0

  const hasNotInStock = note.deliveries.some((delivery) => !delivery.stockedAt)

  const isShort = note.items.some((item) => item.shortQuantity > 0)

  const warehouseName = (id: number) => warehouses?.find((warehouse) => warehouse.id === id)?.name ?? "…"

  // As the PDF: a line's remarks from every delivery, and why more than ordered arrived.
  const remarks = (productId: string, excessReason: string | null) =>
    [
      ...note.deliveries.flatMap((delivery) => delivery.items.filter((item) => item.productId === productId && item.remarks).map((item) => item.remarks)),
      ...(excessReason ? [`Excess: ${excessReason}`] : []),
    ].join("; ")

  const lastDelivery = note.deliveries.at(-1)

  const invoices = note.deliveries.flatMap((delivery) => (delivery.supplierInvoiceNumber ? [delivery.supplierInvoiceNumber] : []))

  // As the printed GRN, which leaves out the rows it has no value for.
  const info: [string, ReactNode][] = [
    ["Date", lastDelivery ? format.date(lastDelivery.receivedDate) : null],
    ["GRN No.", number],
    [
      "PO No.",
      requisition.purchaseOrder &&
        link(can("PURCHASE_ORDERS.VIEW"), `/purchase-orders/${requisition.purchaseOrder.id}`, requisition.purchaseOrder.purchaseOrderNumber),
    ],
    ["IR No.", link(can("INTERNAL_REQUISITIONS.VIEW"), `/internal-requisitions/${requisition.id}`, requisition.internalRequisitionNumber)],
    ["Supplier Code", supplier.code],
    ["Supplier Invoice", invoices.join(", ") || null],
    ["Supplier VAT No.", supplier.vatNumber],
  ]

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <TopBarActions>
        <BackButton to="/goods-received-notes" label="Goods received notes" />
        {canEdit && <TopBarButton to={`/goods-received-notes/${note.id}/deliveries/new`} icon={PlusIcon} label="Enter delivery" />}
        {canComplete && hasNotInStock && (
          <ConfirmButton
            icon={PackageCheckIcon}
            label="Mark partially completed"
            title={`Mark ${number} partially completed?`}
            description="Every delivery entered so far goes into stock. The GRN stays open: more deliveries can be entered and edited."
            pending={markPartiallyCompleted.isPending}
            onConfirm={(close) => markPartiallyCompleted.mutate(note.id, { onSuccess: close })}
          />
        )}
        {canComplete && hasEntered && !isShort && (
          <ConfirmButton
            icon={CheckIcon}
            label="Complete"
            primary
            title={`Complete ${number}?`}
            description="Everything ordered has arrived. What is still only entered goes into stock, and no more deliveries can be entered."
            pending={complete.isPending}
            onConfirm={(close) => complete.mutate(note.id, { onSuccess: close })}
          />
        )}
        {canComplete && hasEntered && isShort && (
          <ReasonButton
            icon={CheckCheckIcon}
            label="Complete as incomplete"
            title={`Complete ${number} with goods still short?`}
            description="Use this when the rest won't come. What is still only entered goes into stock, and no more deliveries can be entered. Say why."
            pending={completeIncomplete.isPending}
            onConfirm={(reason, close) => completeIncomplete.mutate({ id: note.id, reason }, { onSuccess: close })}
          />
        )}
        {status === "draft" && can("GOODS_RECEIVED_NOTES.CANCEL") && (
          <ReasonButton
            icon={BanIcon}
            label="Cancel GRN"
            title={`Cancel ${number}?`}
            description="Nothing of it is in stock. Its purchase order or internal requisition stays as it is, and can then be cancelled. This can't be undone."
            destructive
            pending={cancel.isPending}
            onConfirm={(reason, close) => cancel.mutate({ id: note.id, reason }, { onSuccess: close })}
          />
        )}
        {canAddSerials && (
          <TopBarButton to={`/goods-received-notes/${note.id}/serials`} icon={ScanBarcodeIcon} label="Add serial numbers" />
        )}
        <PdfButtons
          fileName={`${note.grnNumber}.pdf`}
          document={() =>
            import("./GoodsReceivedNoteDocument").then((module) =>
              <module.GoodsReceivedNoteDocument goodsReceivedNote={note} countryName={addressCountry(note.supplier.country)} />,
            )
          }
        />
      </TopBarActions>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Goods received note {number}</h1>
        <GoodsReceivedNoteStatusLabel status={status} />
      </div>
      <div className="relative pt-3">
        <div aria-hidden className={cn(backCardClass, statusBand(status))}>
          <div className={backCardFadeClass} />
        </div>
        <Card className={glassCardClass}>
          <div className={glassEdgeClass} />
          <div className="flex flex-col gap-6 p-5 text-sm sm:p-8">
            {/* Letterhead, as on the printed GRN: the logo and the company on the left, the GRN's details on the right. */}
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
                <h2 className="mb-2 text-base font-semibold tracking-wide">GOODS RECEIVED NOTE</h2>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
                  {info.map(
                    ([label, value]) =>
                      value && (
                        <div key={label} className="contents">
                          <dt className="text-muted-foreground">{label}</dt>
                          <dd className="text-right">{value}</dd>
                        </div>
                      ),
                  )}
                </dl>
              </div>
            </div>
            {/* As on the printed GRN: the supplier on the left, the receiver on the right. */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-1.5 text-xs text-muted-foreground">Supplier:</p>
                <div className="rounded-md border border-foreground/60 px-3 py-2.5 text-xs leading-relaxed">
                  {can("SUPPLIERS.VIEW") ? (
                    <Link to={`/suppliers/${note.supplierId}`} className="font-medium text-primary hover:underline">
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
                <p className="mb-1.5 text-xs text-muted-foreground">Received By:</p>
                <div className="rounded-md border border-foreground/60 px-3 py-2.5 text-xs leading-relaxed">
                  {deliverTo.map((line, index) => (
                    <p key={line} className={cn(index === 0 && "font-medium")}>
                      {line}
                    </p>
                  ))}
                  {note.creator && <p className="mt-1.5">Prepared By: {note.creator.name}</p>}
                </div>
              </div>
            </div>
            {/* The printed GRN's lines, with what the team needs besides: outstanding and serial numbers. Only this table
                scrolls sideways on a phone. */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[48rem] border-y text-xs">
                <thead className="border-b font-semibold">
                  <tr className="[&>th]:px-2 [&>th]:py-3 [&>th]:text-center">
                    <th className="w-10">#</th>
                    <th>Item Description</th>
                    <th>Image</th>
                    <th>Ordered Qty</th>
                    <th>Delivered Qty</th>
                    <th>Short / Excess</th>
                    <th>Serial Numbers</th>
                    <th className="text-left!">Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {note.items.map((item) => (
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
                      <td className="tabular-nums">{item.orderedQuantity}</td>
                      <td className="font-medium tabular-nums">{item.receivedQuantity}</td>
                      <td className={cn("tabular-nums", balanceLabel(item) && "font-medium text-status-open")}>{balanceLabel(item) || "-"}</td>
                      <td className="tabular-nums">
                        {item.product.trackingType === "serial" ? (
                          <>
                            {item.serialsEntered} / {item.stockedQuantity}
                            {item.serialsEntered > 0 && can("SERIAL_ITEMS.VIEW") && (
                              <Link
                                to={`/serial-items?productId=${item.productId}`}
                                className="ml-2 text-muted-foreground underline underline-offset-4"
                              >
                                units
                              </Link>
                            )}
                          </>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="text-left! whitespace-pre-line">{remarks(item.productId, item.excessReason) || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {serialsMissing > 0 && (
              <p className="text-sm text-muted-foreground">
                {serialsMissing} unit(s) are in stock without serial numbers. Adding them is optional: here now or later, or when
                they are sold.
              </p>
            )}
          </div>
        </Card>
      </div>
      {/* What the printed GRN leaves out: for staff. */}
      <Card className="gap-0 p-5 text-sm shadow-card">
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          <Info label="Status">
            <GoodsReceivedNoteStatusLabel status={status} />
          </Info>
          <Info label="Branch">{branchName}</Info>
          <Info label="Created">
            {format.dateTime(note.createdAt)}
            {note.creator && ` by ${note.creator.name}`}
          </Info>
          {note.incompleteReason && <Info label="Why it was completed incomplete">{note.incompleteReason}</Info>}
          {status === "cancelled" && (
            <>
              <Info label="Cancelled">
                {note.cancelledAt && format.dateTime(note.cancelledAt)}
                {note.canceller && ` by ${note.canceller.name}`}
              </Info>
              <Info label="Reason for cancelling">{note.cancelReason}</Info>
            </>
          )}
        </dl>
      </Card>
      <Card className="gap-3 p-5 text-sm shadow-card">
        <h2 className="text-base font-semibold">Deliveries</h2>
        {!hasEntered && <p className="text-muted-foreground">No delivery entered yet.</p>}
        <ol className="divide-y">
          {note.deliveries.map((delivery) => (
            <li key={delivery.id} className="space-y-1 py-3 first:pt-0 last:pb-0">
              <p className="font-medium">
                Delivery {delivery.deliveryNo} · {format.date(delivery.receivedDate)}
                {!delivery.isImported && ` · into ${warehouseName(delivery.warehouseId)}`}
                {delivery.supplierInvoiceNumber && ` · supplier invoice ${delivery.supplierInvoiceNumber}`}
                {delivery.isImported && <span className="font-normal text-muted-foreground"> · imported from the old system</span>}
                {!delivery.isImported && (
                  <span className="font-normal text-muted-foreground"> · {delivery.stockedAt ? "in stock" : "entered, not in stock yet"}</span>
                )}
                {canEdit && !delivery.isImported && (
                  <Link
                    to={`/goods-received-notes/${note.id}/deliveries/${delivery.deliveryNo}/edit`}
                    className="ml-3 inline-flex items-center gap-1 text-sm font-normal text-primary hover:underline"
                  >
                    <PencilIcon className="size-3.5" />
                    Edit
                  </Link>
                )}
              </p>
              {delivery.remarks && <p className="text-muted-foreground">{delivery.remarks}</p>}
              <ul className="list-disc pl-5">
                {delivery.items.map((item) => (
                  <li key={item.productId}>
                    {item.quantity} × {item.product.sku} {item.product.title}
                    {item.remarks && <span className="text-muted-foreground"> ({item.remarks})</span>}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">
                Recorded {format.dateTime(delivery.createdAt)}
                {delivery.creator && ` by ${delivery.creator.name}`}
              </p>
            </li>
          ))}
        </ol>
      </Card>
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

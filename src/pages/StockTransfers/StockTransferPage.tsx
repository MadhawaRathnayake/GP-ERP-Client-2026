import {
  ArrowLeftRightIcon,
  BanIcon,
  CheckIcon,
  FingerprintIcon,
  PackageCheckIcon,
  PackageIcon,
  PencilIcon,
  SendIcon,
  TruckIcon,
  XIcon,
} from "lucide-react"
import { useParams } from "react-router-dom"

import { useCan } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { DetailCard, DetailSkeleton, Field, StatTile } from "@/components/DetailCard"
import { DocumentLink } from "@/components/DocumentLink"
import { LifecycleBar, type LifecycleStep, type LifecycleStepState } from "@/components/LifecycleBar"
import { QueryError } from "@/components/StatusView"
import { StatusPill, type PillTone } from "@/components/StatusPill"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, PdfButtons, TopBarButton } from "@/components/TopBarButton"
import { Card } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useBranchName, useWarehouseName } from "@/pages/Admin/api"
import { ApprovalHistory, ReasonButton } from "@/pages/InternalRequisitions/InternalRequisitionPage"
import { ProductThumbnail } from "@/pages/Products/ProductPicker"
import { ConfirmButton } from "@/pages/MoneyDocuments/Quotations/QuotationPage"

import { useApproveStockTransfer, useCancelStockTransfer, useRejectStockTransfer, useStockTransfer } from "./api"
import { canShip, inTransit, isCancellable, isEditable, statusLabels, toSend, type StockTransfer } from "./types"

export function StockTransferPage() {
  const { id = "" } = useParams()
  const can = useCan()
  const format = useFormat()
  const { data: transfer, isPending, isError, error } = useStockTransfer(id)
  const branchName = useBranchName(transfer?.branchId)
  const from = useWarehouseName(transfer?.fromWarehouseId) ?? "…"
  const to = useWarehouseName(transfer?.toWarehouseId) ?? "…"
  const approve = useApproveStockTransfer()
  const reject = useRejectStockTransfer()
  const cancel = useCancelStockTransfer()

  if (isPending || isError) {
    return (
      <div className="mx-auto max-w-6xl">
        <TopBarActions>
          <BackButton to="/stock-transfers" label="Stock transfers" />
        </TopBarActions>
        {isPending ? <DetailSkeleton label="Loading stock transfer" /> : <QueryError error={error} />}
      </div>
    )
  }

  const { status, stockTransferNumber: number } = transfer
  const total = (figure: (item: StockTransfer["items"][number]) => number) => transfer.items.reduce((sum, item) => sum + figure(item), 0)
  const unitsToSend = total(toSend)
  const unitsInTransit = total(inTransit)
  const steps = lifecycle(transfer)
  // The one main button is the next thing to do.
  const next = status === "pending" ? "approve" : canShip(status) && unitsToSend > 0 ? "send" : "receive"

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <TopBarActions>
        <BackButton to="/stock-transfers" label="Stock transfers" />
        {isEditable(status) && can("STOCK_TRANSFERS.EDIT") && (
          <TopBarButton to={`/stock-transfers/${transfer.id}/edit`} icon={PencilIcon} label={status === "rejected" ? "Edit & resubmit" : "Edit"} />
        )}
        {isCancellable(status) && can("STOCK_TRANSFERS.DELETE") && (
          <ReasonButton
            icon={BanIcon}
            label="Cancel transfer"
            title={`Cancel ${number}?`}
            description={
              status === "rejected"
                ? "Nothing is reserved for it any more. This can't be undone."
                : `The goods reserved for it in ${from} can be sold again. This can't be undone.`
            }
            destructive
            pending={cancel.isPending}
            onConfirm={(reason, close) => cancel.mutate({ id: transfer.id, reason }, { onSuccess: close })}
          />
        )}
        {status === "pending" && can("STOCK_TRANSFERS.APPROVE") && (
          <ConfirmButton
            icon={CheckIcon}
            label="Approve"
            primary={next === "approve"}
            title={`Approve ${number}?`}
            description={`${from} may then send it. Its goods stay reserved there until they are sent; it can't be edited after this.`}
            pending={approve.isPending}
            onConfirm={(close) => approve.mutate(transfer.id, { onSuccess: close })}
          />
        )}
        {status === "pending" && can("STOCK_TRANSFERS.REJECT") && (
          <ReasonButton
            icon={XIcon}
            label="Reject"
            title={`Reject ${number}?`}
            description={`The goods reserved for it in ${from} can be sold again. Whoever can edit it may change it and submit it again.`}
            destructive
            pending={reject.isPending}
            onConfirm={(reason, close) => reject.mutate({ id: transfer.id, reason }, { onSuccess: close })}
          />
        )}
        {canShip(status) && unitsToSend > 0 && can("STOCK_TRANSFERS.SEND") && (
          <TopBarButton tone={next === "send" ? "main" : "soft"} to={`/stock-transfers/${transfer.id}/send`} icon={SendIcon} label="Send a shipment" />
        )}
        {unitsInTransit > 0 && can("STOCK_TRANSFERS.RECEIVE") && (
          <TopBarButton tone={next === "receive" ? "main" : "soft"} to={`/stock-transfers/${transfer.id}/receive`} icon={PackageCheckIcon} label="Receive" />
        )}
        <PdfButtons
          fileName={`${number}.pdf`}
          document={() =>
            import("./StockTransferDocument").then((module) => (
              <module.StockTransferDocument transfer={transfer} from={from} to={to} branch={branchName ?? ""} />
            ))
          }
        />
      </TopBarActions>

      {/* Profile: the number and route, then the figures checked first. */}
      <Card className="gap-0 py-0 shadow-card">
        <div className="bg-linear-to-br from-primary/15 via-chart-2/8 to-chart-5/10 p-5 sm:p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-16 max-w-56 min-w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-chart-1/15 px-4 text-chart-1">
              <span className="text-[0.65rem] font-medium tracking-widest uppercase opacity-80">Transfer</span>
              <span className="max-w-full truncate font-mono text-lg font-semibold">{number}</span>
            </div>
            <div className="min-w-0 space-y-2">
              <h1 className="truncate text-2xl font-semibold tracking-tight">
                {from} → {to}
              </h1>
              <StatusPill tone={statusTone(steps)} dot>
                {statusLabels[status]}
              </StatusPill>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 divide-x border-t sm:grid-cols-4">
          <StatTile icon={PackageIcon} tone="blue" label="Units to move" value={total((item) => item.quantity)} />
          <StatTile icon={SendIcon} tone="amber" label="Still to send" value={unitsToSend} />
          <StatTile icon={TruckIcon} tone="violet" label="In transit" value={unitsInTransit} />
          <StatTile icon={PackageCheckIcon} tone="teal" label="Received" value={total((item) => item.receivedQuantity)} />
        </div>
      </Card>

      <Card className="p-5 shadow-card sm:p-6">
        <LifecycleBar steps={steps} label={statusLabels[status]} />
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <LinesCard transfer={transfer} />
          <MovesCard transfer={transfer} />
        </div>

        <div className="space-y-5">
          <DetailCard title="Transfer" icon={ArrowLeftRightIcon} tone="blue" single>
            <Field label="From">{from}</Field>
            <Field label="To">{to}</Field>
            <Field label="Remarks">{transfer.remarks && <span className="whitespace-pre-line">{transfer.remarks}</span>}</Field>
            {status === "cancelled" && <Field label="Reason for cancelling">{transfer.cancelReason}</Field>}
          </DetailCard>
          <DetailCard title="Record" icon={FingerprintIcon} tone="violet" single>
            <Field label="Transfer number">
              <span className="font-mono">{number}</span>
            </Field>
            <Field label="Branch">{branchName}</Field>
            <Field label="Prepared by">{transfer.creator?.name}</Field>
            <Field label="Created">{format.dateTime(transfer.createdAt)}</Field>
            {transfer.cancelledAt && (
              <Field label="Cancelled">
                {format.dateTime(transfer.cancelledAt)}
                {transfer.canceller && ` by ${transfer.canceller.name}`}
              </Field>
            )}
          </DetailCard>
          <Card className="p-5 shadow-card">
            <ApprovalHistory approvals={transfer.approvals} />
          </Card>
        </div>
      </div>
    </div>
  )
}

// Each line with how much of it has been sent, is on the way and has arrived, and the units travelling on it.
function LinesCard({ transfer }: { transfer: StockTransfer }) {
  return (
    <Card className="gap-0 py-0 shadow-card">
      <div className="flex items-center gap-3 border-b bg-linear-to-r from-chart-2/10 to-transparent px-5 py-3">
        <span className="flex size-8 items-center justify-center rounded-lg bg-chart-2/15 text-chart-2">
          <PackageIcon className="size-4" />
        </span>
        <h2 className="font-medium">Products</h2>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10 pl-5">#</TableHead>
            <TableHead>Product</TableHead>
            <TableHead>Image</TableHead>
            <TableHead className="text-right">Quantity</TableHead>
            <TableHead className="text-right">Sent</TableHead>
            <TableHead className="text-right">In transit</TableHead>
            <TableHead className="pr-5 text-right">Received</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {transfer.items.map((item) => (
            <TableRow key={item.id}>
              <TableCell className="pl-5 align-top">{item.lineNo}</TableCell>
              <TableCell className="max-w-80 align-top whitespace-normal">
                <span className="block font-medium">{item.product.sku}</span>
                <span className="block text-sm">{item.product.title}</span>
                {item.invoice && (
                  <span className="block text-xs text-muted-foreground">
                    Goods sold on{" "}
                    <DocumentLink permission="INVOICES.VIEW" to={`/invoices/${item.invoice.id}`}>
                      {item.invoice.invoiceNumber ?? "an invoice"}
                    </DocumentLink>
                  </span>
                )}
                {item.serialItems.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-xs">
                    {item.serialItems.map((unit) => (
                      <li key={unit.serialItemId} className="font-mono">
                        {unit.serialItem.serialNumber}{" "}
                        <span className="font-sans text-muted-foreground">{unit.receiptId === null ? "in transit" : "received"}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </TableCell>
              <TableCell className="align-top">
                <ProductThumbnail src={item.product.imageUrl} alt={item.product.title} />
              </TableCell>
              <TableCell className="text-right align-top font-medium tabular-nums">{item.quantity}</TableCell>
              <TableCell className="text-right align-top tabular-nums">{item.sentQuantity}</TableCell>
              <TableCell className="text-right align-top tabular-nums">{inTransit(item)}</TableCell>
              <TableCell className="pr-5 text-right align-top tabular-nums">{item.receivedQuantity}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  )
}

// Every shipment and receipt, oldest first: when, by whom, and how many of which product.
function MovesCard({ transfer }: { transfer: StockTransfer }) {
  const format = useFormat()
  const skuOf = (lineId: number) => transfer.items.find((item) => item.id === lineId)?.product.sku ?? "?"
  const moves = [
    ...transfer.shipments.map((shipment) => ({ ...shipment, key: `s${shipment.id}`, label: `Shipment ${shipment.shipmentNo} sent` })),
    ...transfer.receipts.map((receipt) => ({ ...receipt, key: `r${receipt.id}`, label: `Receipt ${receipt.receiptNo} received` })),
  ].toSorted((a, b) => a.createdAt.localeCompare(b.createdAt))

  return (
    <DetailCard title="Shipments and receipts" icon={TruckIcon} tone="amber" single>
      {moves.length === 0 ? (
        <p className="text-muted-foreground">Nothing sent yet.</p>
      ) : (
        moves.map((move) => (
          <div key={move.key} className="space-y-0.5">
            <p>
              <span className="font-medium">{move.label}</span>{" "}
              <span className="text-sm text-muted-foreground">
                {format.dateTime(move.createdAt)}
                {move.creator && ` by ${move.creator.name}`}
              </span>
            </p>
            <p className="text-sm">{move.items.map((item) => `${skuOf(item.stockTransferItemId)} × ${item.quantity}`).join(", ")}</p>
            {move.remarks && <p className="text-sm whitespace-pre-line text-muted-foreground">{move.remarks}</p>}
          </div>
        ))
      )}
    </DetailCard>
  )
}

// The transfer's life as four steps. The server gives the status and every figure; this only words them. "current" is
// the step reached last (LifecycleBar's meaning); a rejected or cancelled transfer stopped at the step after it.
function lifecycle(transfer: StockTransfer): LifecycleStep[] {
  const { status, shipments, receipts } = transfer
  const approval = transfer.approvals.findLast((decision) => decision.decision === "approved")
  const lastShipment = shipments.at(-1)
  const lastReceipt = receipts.at(-1)
  const allSent = transfer.items.every((item) => toSend(item) === 0)
  const stopped = status === "rejected" || status === "cancelled"

  // How far it got: 0 made, 1 approved, 2 sent (a first shipment), 3 received (a first receipt).
  let reached = 0
  if (status === "approved" || (status === "cancelled" && approval)) reached = 1
  else if (status === "inTransit") reached = receipts.length > 0 ? 3 : 2
  else if (status === "completed") reached = 3

  const stateOf = (index: number): LifecycleStepState => {
    if (index < reached) return "done"
    if (index === reached) return status === "completed" || stopped ? "done" : "current"
    return stopped && index === reached + 1 ? "stopped" : "pending"
  }

  return [
    { key: "made", label: "Made", state: stateOf(0), at: transfer.createdAt, by: transfer.creator?.name },
    { key: "approved", label: "Approved", state: stateOf(1), at: reached >= 1 ? approval?.createdAt : null, by: reached >= 1 ? approval?.creator?.name : null },
    { key: "sent", label: allSent ? "Sent" : "Sending", state: stateOf(2), at: lastShipment?.createdAt, by: lastShipment?.creator?.name },
    {
      key: "received",
      label: status === "inTransit" && receipts.length > 0 ? "Receiving" : "Received",
      state: stateOf(3),
      at: lastReceipt?.createdAt,
      by: lastReceipt?.creator?.name,
    },
  ]
}

// Red once stopped, green when every step is done, blue while under way: the bar's own colours.
function statusTone(steps: LifecycleStep[]): PillTone {
  if (steps.some((step) => step.state === "stopped")) return "bad"
  if (steps.every((step) => step.state === "done")) return "good"
  return "info"
}

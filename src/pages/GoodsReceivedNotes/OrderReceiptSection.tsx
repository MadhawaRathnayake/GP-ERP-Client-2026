import { FilePlusIcon, PackageOpenIcon } from "lucide-react"
import { useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { useCan } from "@/app/auth"
import { QueryError } from "@/components/StatusView"
import { TopBarButton } from "@/components/TopBarButton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { newRequestKey } from "@/lib/http"
import { cn } from "@/lib/utils"
import { useCreateGoodsReceivedNote, useOrderReceipt } from "./api"
import { GoodsReceivedNoteStatusLabel } from "./GoodsReceivedNotesPage"
import type { OrderReceipt } from "./types"

// A line's state for the whole order: what was entered on its GRN against what was ordered.
function lineStatus({ orderedQuantity, receivedQuantity }: ReceiptLine) {
  if (receivedQuantity === 0) return { label: "Not received", colour: "text-muted-foreground" }
  if (receivedQuantity < orderedQuantity) return { label: `Short −${orderedQuantity - receivedQuantity}`, colour: "text-status-open" }
  if (receivedQuantity > orderedQuantity) return { label: `Excess +${receivedQuantity - orderedQuantity}`, colour: "text-status-open" }
  return { label: "Received in full", colour: "text-status-confirmed" }
}

type ReceiptLine = OrderReceipt["lines"][number]

// What an order (an IR's purchase order, or an international IR) has received on its GRN, line by line. On the
// purchase order page and the international IR page, each of which also has CreateGoodsReceivedNoteButtons with its
// action buttons.
export function OrderReceiptSection({ internalRequisitionId }: { internalRequisitionId: number }) {
  const can = useCan()
  const { data: receipt, isPending, isError, error } = useOrderReceipt(String(internalRequisitionId))

  const canCreate = can("GOODS_RECEIVED_NOTES.CREATE")

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Goods received</h2>
      {isPending ? (
        <p className="text-sm text-muted-foreground">Loading what has been received…</p>
      ) : isError ? (
        <QueryError error={error} />
      ) : (
        <>
          {/* Says why there are no Create GRN buttons. */}
          {receipt.blockedReason && canCreate && <p className="text-sm text-muted-foreground">{receipt.blockedReason}.</p>}
          {receipt.goodsReceivedNote && (
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <Link to={`/goods-received-notes/${receipt.goodsReceivedNote.id}`} className="font-medium hover:underline">
                {receipt.goodsReceivedNote.grnNumber}
              </Link>
              <GoodsReceivedNoteStatusLabel status={receipt.goodsReceivedNote.status} />
            </p>
          )}
          {receipt.lines.length > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>SKU</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead className="text-right">Ordered</TableHead>
                  <TableHead className="text-right">Received</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {receipt.lines.map((line) => {
                  const status = lineStatus(line)
                  return (
                    <TableRow key={line.productId}>
                      <TableCell>{line.product.sku}</TableCell>
                      <TableCell className="whitespace-normal">{line.product.title}</TableCell>
                      <TableCell className="text-right">{line.orderedQuantity}</TableCell>
                      <TableCell className="text-right">{line.receivedQuantity}</TableCell>
                      <TableCell className={cn("font-medium", status.colour)}>{status.label}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </>
      )}
    </section>
  )
}

// For the page's action buttons, when the order's GRN can be created now and the user may. Both make the same draft
// GRN: "Create draft GRN" leaves it for the warehouse team, "Finalize and create GRN" opens its delivery form at once.
export function CreateGoodsReceivedNoteButtons({ receipt }: { receipt: OrderReceipt | undefined }) {
  const can = useCan()
  const navigate = useNavigate()
  const [requestKey] = useState(newRequestKey)
  const create = useCreateGoodsReceivedNote(requestKey)

  if (!receipt || receipt.blockedReason || !can("GOODS_RECEIVED_NOTES.CREATE")) return null

  const source = receipt.purchaseOrder
    ? ({ document: "purchase-orders", id: receipt.purchaseOrder.id } as const)
    : ({ document: "internal-requisitions", id: receipt.internalRequisitionId } as const)

  // Opens the new GRN's delivery form at once, so the user enters what arrived.
  const finalizeAndOpen = () => create.mutate(source, { onSuccess: (note) => navigate(`/goods-received-notes/${note.id}/deliveries/new`) })

  return (
    <>
      <TopBarButton tone="main" icon={PackageOpenIcon} label="Finalize and create GRN" disabled={create.isPending} onClick={finalizeAndOpen} />
      <TopBarButton icon={FilePlusIcon} label="Create draft GRN" disabled={create.isPending} onClick={() => create.mutate(source)} />
    </>
  )
}

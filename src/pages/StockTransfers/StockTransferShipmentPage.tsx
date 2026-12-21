import { PackageCheckIcon, SendIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { PageLoader } from "@/components/PageLoader"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { newRequestKey } from "@/lib/http"
import { useWarehouseName } from "@/pages/Admin/api"
import { useSendShipment, useStockTransfer } from "./api"
import { inTransit, toSend, type BatchInput, type StockTransfer, type StockTransferItem } from "./types"

const draftKey = (mode: Mode, transferId: number) => `gp-erp.stock-transfer-${mode}.${transferId}`

function readDraft(key: string): BatchDraft {
  try {
    const saved = localStorage.getItem(key)
    if (saved) {
      const draft = JSON.parse(saved) as Partial<BatchDraft>
      return { counts: draft.counts ?? {}, remarks: draft.remarks ?? "" }
    }
  } catch {
    // Unreadable or unavailable: start empty.
  }

  return { counts: {}, remarks: "" }
}

function writeDraft(key: string, draft: BatchDraft | null) {
  try {
    if (draft) localStorage.setItem(key, JSON.stringify(draft))
    else localStorage.removeItem(key)
  } catch {
    // Not kept; nothing else to do.
  }
}

type Mode = "send" | "receive"

interface TransferBatchFormProps {
  mode: Mode
  transfer: StockTransfer
  pending: boolean
  // Call `saved` once the server has saved the batch: it forgets the counts kept on the device.
  onSave: (batch: BatchInput, saved: () => void) => void
}

// The counts typed so far, kept on the device until they are saved, so a reload, a lost signal or a flat battery
// doesn't lose them (the server takes the whole batch at once). Lines that are no longer open are ignored; the server
// checks everything again on save. Storage can be unavailable (private mode): then nothing is kept.
interface BatchDraft {
  // The typed count per line id.
  counts: Record<number, string>
  remarks: string
}

// Sending a shipment, on the warehouse's phone (Zebra TC21) or a computer: how many of each line go now. Transfers move
// quantities, not serial numbers. Nothing is saved until Send; then the goods leave the source warehouse and are in
// transit until the destination receives them.
export function StockTransferShipmentPage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const transfer = useStockTransfer(id)
  const [requestKey] = useState(newRequestKey)
  const send = useSendShipment(requestKey)

  if (transfer.isPending) return <PageLoader />

  if (transfer.isError) return <QueryError error={transfer.error} />

  return (
    <TransferBatchForm
      mode="send"
      transfer={transfer.data}
      pending={send.isPending}
      onSave={(batch, saved) =>
        send.mutate(batch, {
          onSuccess: () => {
            saved()
            navigate(`/stock-transfers/${id}`, { replace: true })
          },
        })
      }
    />
  )
}

// A shipment (send) or a receipt (receive): both list the lines with something left to move, take a count of each, and
// save them together. Shared with StockTransferReceiptPage.
export function TransferBatchForm({ mode, transfer, pending, onSave }: TransferBatchFormProps) {
  const from = useWarehouseName(transfer.fromWarehouseId) ?? "…"
  const to = useWarehouseName(transfer.toWarehouseId) ?? "…"

  const key = draftKey(mode, transfer.id)

  const [counts, setCounts] = useState(() => readDraft(key).counts)

  const [remarks, setRemarks] = useState(() => readDraft(key).remarks)

  useEffect(() => writeDraft(key, { counts, remarks }), [key, counts, remarks])

  const [confirming, setConfirming] = useState(false)

  const leftOf = mode === "send" ? toSend : inTransit

  const lines = transfer.items.filter((item) => leftOf(item) > 0)

  const back = { to: `/stock-transfers/${transfer.id}`, label: transfer.stockTransferNumber }

  const countOf = (item: StockTransferItem) => counts[item.id] ?? ""

  // How many of the line move now: the typed count (0 if not a number).
  const quantityOf = (item: StockTransferItem) => (/^\d+$/.test(countOf(item)) ? Number(countOf(item)) : 0)

  const setCount = (item: StockTransferItem, count: string) => setCounts((all) => ({ ...all, [item.id]: count }))

  const tooMany = lines.filter((item) => quantityOf(item) > leftOf(item))

  const chosen = lines.filter((item) => quantityOf(item) > 0)

  const units = chosen.reduce((sum, item) => sum + quantityOf(item), 0)

  const save = () =>
    onSave(
      {
        id: transfer.id,
        remarks: remarks.trim() || null,
        items: chosen.map((item) => ({ stockTransferItemId: item.id, quantity: quantityOf(item) })),
      },
      () => writeDraft(key, null),
    )

  const words =
    mode === "send"
      ? {
          title: `Send a shipment of ${transfer.stockTransferNumber}`,
          route: `From ${from} to ${to}`,
          left: "to send",
          none: "Everything has been sent.",
          button: "Send",
          icon: SendIcon,
          example: "e.g. Sent with the 3 pm van",
          confirm: `Send: takes ${units} unit(s) out of ${from}. They show as in transit until ${to} receives them. This can't be undone.`,
        }
      : {
          title: `Receive goods of ${transfer.stockTransferNumber}`,
          route: `Into ${to}, from ${from}`,
          left: "in transit",
          none: "Nothing is in transit.",
          button: "Receive",
          icon: PackageCheckIcon,
          example: "e.g. One box slightly damaged",
          confirm: `Receive: puts ${units} unit(s) into ${to}'s stock. This can't be undone.`,
        }

  const SaveIcon = words.icon

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <TopBarActions>
        <BackButton to={back.to} label={back.label} />
      </TopBarActions>
      <div>
        <h1 className="text-xl font-semibold">{words.title}</h1>
        <p className="text-sm text-muted-foreground">{words.route}</p>
      </div>
      {lines.length === 0 ? (
        <p className="text-sm text-muted-foreground">{words.none}</p>
      ) : (
        <>
          <div className="space-y-3">
            {lines.map((item) => {
              const left = leftOf(item)
              const quantity = quantityOf(item)
              return (
                <section key={item.id} className="space-y-2 rounded-md border p-3">
                  <h2 className="flex flex-wrap items-baseline justify-between gap-2 text-sm font-medium">
                    <span>
                      {item.product.sku} <span className="font-normal text-muted-foreground">{item.product.title}</span>
                    </span>
                    <span className={quantity > left ? "text-destructive" : quantity === left ? "text-primary" : undefined}>
                      {quantity} / {left} {words.left}
                    </span>
                  </h2>
                  {item.invoice && <p className="text-xs text-muted-foreground">Goods sold on {item.invoice.invoiceNumber}.</p>}
                  <div className="flex items-center gap-2">
                    <Input
                      aria-label={`How many ${item.product.sku}`}
                      className="h-12 w-28"
                      inputMode="numeric"
                      placeholder="0"
                      value={countOf(item)}
                      onFocus={(event) => event.currentTarget.select()}
                      onChange={(event) => setCount(item, event.target.value.replace(/\D/g, ""))}
                    />
                    <Button type="button" variant="outline" className="h-12" onClick={() => setCount(item, String(left))}>
                      All {left}
                    </Button>
                  </div>
                </section>
              )
            })}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="batch-remarks">Remarks</Label>
            <Input id="batch-remarks" value={remarks} maxLength={2000} onChange={(event) => setRemarks(event.target.value)} placeholder={words.example} />
          </div>
          {tooMany.length > 0 && (
            <p className="text-sm text-destructive">
              More than is {words.left}: {tooMany.map((item) => item.product.sku).join(", ")}
            </p>
          )}
          <Button className="h-12 w-full" disabled={pending || units === 0 || tooMany.length > 0} onClick={() => setConfirming(true)}>
            <SaveIcon />
            {units === 0 ? `Nothing chosen to ${words.button.toLowerCase()}` : `${words.button} ${units} unit(s)`}
          </Button>
          <Dialog open={confirming} onOpenChange={setConfirming}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  {words.button} {units} unit(s)?
                </DialogTitle>
                <DialogDescription>{words.confirm}</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">Back</Button>
                </DialogClose>
                <Button disabled={pending} onClick={save}>
                  {pending ? "Saving…" : words.button}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  )
}

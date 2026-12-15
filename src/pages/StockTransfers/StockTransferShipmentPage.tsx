import { CheckCircle2Icon, PackageCheckIcon, SendIcon, Trash2Icon, XCircleIcon } from "lucide-react"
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
import { cn } from "@/lib/utils"
import { useWarehouseName } from "@/pages/Admin/api"
import { scanFeedback } from "@/pages/SerialItems/scan"
import { ScanInput } from "@/pages/SerialItems/ScanInput"

import { useSendShipment, useStockTransfer } from "./api"
import { inTransit, toSend, type BatchInput, type StockTransfer, type StockTransferItem } from "./types"

// Sending a shipment, on the warehouse's phone (Zebra TC21) or a computer: how many of each line go now, and for a
// serial product the serial of each unit. Nothing is saved until Send; then the goods leave the source warehouse and
// are in transit until the destination receives them.
export function StockTransferShipmentPage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const transfer = useStockTransfer(id)
  const send = useSendShipment()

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
            navigate(`/stock-transfers/${id}`)
          },
        })
      }
    />
  )
}

type Mode = "send" | "receive"

// What one line of the batch holds so far: a count for a quantity product, scanned serials for a serial product.
interface Entry {
  count: string
  serials: string[]
}

interface TransferBatchFormProps {
  mode: Mode
  transfer: StockTransfer
  pending: boolean
  // Call `saved` once the server has saved the batch: it forgets the scans kept on the device.
  onSave: (batch: BatchInput, saved: () => void) => void
}

// What is chosen and scanned so far, kept on the device until it is saved, so a reload, a lost signal or a flat battery
// doesn't lose a shipment's scans (the server takes the whole batch at once). Lines that are no longer open are ignored;
// the server checks everything again on save. Storage can be unavailable (private mode): then nothing is kept.
interface BatchDraft {
  entries: Record<number, Entry>
  remarks: string
}

const draftKey = (mode: Mode, transferId: number) => `gp-erp.stock-transfer-${mode}.${transferId}`

function readDraft(key: string): BatchDraft {
  try {
    const saved = localStorage.getItem(key)
    if (saved) return JSON.parse(saved) as BatchDraft
  } catch {
    // Unreadable or unavailable: start empty.
  }
  return { entries: {}, remarks: "" }
}

function writeDraft(key: string, draft: BatchDraft | null) {
  try {
    if (draft) localStorage.setItem(key, JSON.stringify(draft))
    else localStorage.removeItem(key)
  } catch {
    // Not kept; nothing else to do.
  }
}

// A shipment (send) or a receipt (receive): both list the lines with something left to move, take a count or the scanned
// serials of each, and save them together. Shared with StockTransferReceiptPage.
export function TransferBatchForm({ mode, transfer, pending, onSave }: TransferBatchFormProps) {
  const from = useWarehouseName(transfer.fromWarehouseId) ?? "…"
  const to = useWarehouseName(transfer.toWarehouseId) ?? "…"
  const key = draftKey(mode, transfer.id)
  const [entries, setEntries] = useState(() => readDraft(key).entries)
  const [activeLineId, setActiveLineId] = useState<number | null>(null)
  const [remarks, setRemarks] = useState(() => readDraft(key).remarks)
  useEffect(() => writeDraft(key, { entries, remarks }), [key, entries, remarks])
  const [last, setLast] = useState<{ ok: boolean; text: string } | null>(null)
  const [confirming, setConfirming] = useState(false)

  const leftOf = mode === "send" ? toSend : inTransit
  const lines = transfer.items.filter((item) => leftOf(item) > 0)
  const serialLines = lines.filter((item) => item.product.trackingType === "serial")
  const activeLine = serialLines.find((item) => item.id === activeLineId) ?? serialLines.find((item) => entryOf(item).serials.length < leftOf(item))
  const back = { to: `/stock-transfers/${transfer.id}`, label: transfer.stockTransferNumber }

  function entryOf(item: StockTransferItem): Entry {
    return entries[item.id] ?? { count: "", serials: [] }
  }
  // How many of the line move now: the scans of a serial line, the typed count of a quantity line (0 if not a number).
  const quantityOf = (item: StockTransferItem) => {
    const entry = entryOf(item)
    if (item.product.trackingType === "serial") return entry.serials.length
    return /^\d+$/.test(entry.count) ? Number(entry.count) : 0
  }
  const setEntry = (item: StockTransferItem, change: Partial<Entry>) => setEntries((all) => ({ ...all, [item.id]: { ...entryOf(item), ...change } }))

  const tooMany = lines.filter((item) => quantityOf(item) > leftOf(item))
  const chosen = lines.filter((item) => quantityOf(item) > 0)
  const units = chosen.reduce((sum, item) => sum + quantityOf(item), 0)

  const report = (ok: boolean, text: string) => {
    scanFeedback(ok)
    setLast({ ok, text })
  }
  // Receiving: a unit of this transfer finds its own line. Otherwise (and for accessory serials) the chosen line.
  const onScan = (code: string) => {
    const key = code.toUpperCase()
    if (Object.values(entries).some((entry) => entry.serials.some((serial) => serial.toUpperCase() === key))) {
      report(false, `${code} is already scanned`)
      return
    }
    const own = mode === "receive" ? serialLines.find((item) => item.serialItems.some((unit) => unit.receiptId === null && unit.serialItem.serialNumber.toUpperCase() === key)) : undefined
    // The scan box is off when every serial line is full, so there is always a line here.
    const line = own ?? activeLine
    if (!line) return
    if (entryOf(line).serials.length >= leftOf(line)) {
      report(false, `${line.product.sku}: all ${leftOf(line)} are scanned`)
      return
    }
    setEntry(line, { serials: [...entryOf(line).serials, code] })
    report(true, `${code} added to ${line.product.sku}`)
  }

  const save = () =>
    onSave(
      {
        id: transfer.id,
        remarks: remarks.trim() || null,
        items: chosen.map((item) => ({ stockTransferItemId: item.id, quantity: quantityOf(item), serialNumbers: entryOf(item).serials })),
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
          {serialLines.length > 0 && (
            <div className="space-y-2">
              <ScanInput
                onScan={onScan}
                disabled={!activeLine}
                placeholder={activeLine ? `Scan a ${activeLine.product.sku} serial` : "Scan a serial number"}
              />
              {last && (
                <p className={cn("flex items-center gap-2 text-sm", last.ok ? "text-primary" : "text-destructive")} role="status">
                  {last.ok ? <CheckCircle2Icon className="size-4" /> : <XCircleIcon className="size-4" />}
                  {last.text}
                </p>
              )}
            </div>
          )}

          <div className="space-y-3">
            {lines.map((item) => {
              const left = leftOf(item)
              const quantity = quantityOf(item)
              const isSerial = item.product.trackingType === "serial"
              return (
                <section
                  key={item.id}
                  className={cn("space-y-2 rounded-md border p-3", isSerial && item.id === activeLine?.id && "border-primary")}
                >
                  <h2 className="flex flex-wrap items-baseline justify-between gap-2 text-sm font-medium">
                    <span>
                      {item.product.sku} <span className="font-normal text-muted-foreground">{item.product.title}</span>
                    </span>
                    <span className={quantity > left ? "text-destructive" : quantity === left ? "text-primary" : undefined}>
                      {quantity} / {left} {words.left}
                    </span>
                  </h2>
                  {item.invoice && <p className="text-xs text-muted-foreground">Goods sold on {item.invoice.invoiceNumber}: its scanned units.</p>}
                  {isSerial ? (
                    <>
                      {item.id !== activeLine?.id && quantity < left && (
                        <Button type="button" variant="outline" size="sm" onClick={() => setActiveLineId(item.id)}>
                          Scan for this line
                        </Button>
                      )}
                      <ul className="space-y-1">
                        {entryOf(item).serials.map((serial) => (
                          <li key={serial} className="flex items-center justify-between gap-2 text-sm">
                            <span className="font-mono">{serial}</span>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              aria-label={`Take ${serial} off`}
                              onClick={() => setEntry(item, { serials: entryOf(item).serials.filter((each) => each !== serial) })}
                            >
                              <Trash2Icon />
                            </Button>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Input
                        aria-label={`How many ${item.product.sku}`}
                        className="h-12 w-28"
                        inputMode="numeric"
                        placeholder="0"
                        value={entryOf(item).count}
                        onFocus={(event) => event.currentTarget.select()}
                        onChange={(event) => setEntry(item, { count: event.target.value.replace(/\D/g, "") })}
                      />
                      <Button type="button" variant="outline" className="h-12" onClick={() => setEntry(item, { count: String(left) })}>
                        All {left}
                      </Button>
                    </div>
                  )}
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

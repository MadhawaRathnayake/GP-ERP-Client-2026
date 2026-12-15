import { CheckCircle2Icon, ScanLineIcon, XCircleIcon } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { ApiError } from "@/lib/http"
import { cn } from "@/lib/utils"

import { scanFeedback } from "./scan"
import { ScanInput } from "./ScanInput"

// A product a scanned unit can still go to: `room` is how many more units it takes.
export interface ScanTarget {
  productId: string
  sku: string
  description: string
  room: number
}

interface SerialScannerProps {
  // Saves one scan and returns the message to show. With newSerialProductId, `code` is registered as a new unit of that
  // product. Rejects with the server's error.
  onScan: (code: string, newSerialProductId?: string) => Promise<string>
  targets: ScanTarget[]
  disabled?: boolean
  placeholder?: string
}

interface NewSerial {
  code: string
  productId: string | null
}

const sameCode = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase()

// The scan box of the serial pages (invoices, warranty invoices, repairs). A serial the system doesn't know yet is added
// only after it is scanned a second time with the same result, so a misread or mistyped serial isn't recorded as a
// new unit. Typing by hand, the user can add it at once instead ("Add as typed").
export function SerialScanner({ onScan, targets, disabled, placeholder }: SerialScannerProps) {
  const [last, setLast] = useState<{ ok: boolean; text: string } | null>(null)
  const [newSerial, setNewSerial] = useState<NewSerial | null>(null)
  const [saving, setSaving] = useState(false)
  const open = targets.filter((target) => target.room > 0)
  const chosen = open.find((target) => target.productId === newSerial?.productId)

  const report = (ok: boolean, text: string) => {
    scanFeedback(ok)
    setLast({ ok, text })
  }

  const save = async (code: string, newSerialProductId?: string) => {
    setSaving(true)
    try {
      report(true, await onScan(code, newSerialProductId))
      setNewSerial(null)
    } catch (error) {
      const unknown = error instanceof ApiError && error.code === "SERIAL_NOT_FOUND"
      if (unknown && !newSerialProductId && open.length > 0) {
        scanFeedback(false)
        setLast(null)
        setNewSerial({ code, productId: open.length === 1 ? open[0]!.productId : null })
      } else {
        setNewSerial(null)
        report(false, error instanceof Error ? error.message : "The scan could not be saved")
      }
    } finally {
      setSaving(false)
    }
  }

  const onCode = (code: string) => {
    // A different code is a scan of its own: a known unit is saved, an unknown one asks to be scanned twice too.
    if (!newSerial || !sameCode(code, newSerial.code)) {
      setNewSerial(null)
      return void save(code)
    }
    if (newSerial.productId === null) return report(false, "Choose which product it is, then scan it again")
    void save(newSerial.code, newSerial.productId)
  }

  return (
    <div className="space-y-3">
      <ScanInput onScan={onCode} disabled={disabled || saving} placeholder={placeholder} />

      {newSerial && (
        <div className="space-y-3 rounded-md border-2 border-primary bg-primary/5 p-4" role="alert">
          <p className="text-base font-semibold">
            <span className="font-mono">{newSerial.code}</span> isn&apos;t in the system yet.
          </p>
          <p className="text-sm text-muted-foreground">Only add it if this unit had no serial number recorded.</p>
          {open.length > 1 && (
            <div className="space-y-2">
              <p className="text-sm font-medium">Which product is it?</p>
              <div className="grid gap-2">
                {open.map((target) => (
                  <Button
                    key={target.productId}
                    type="button"
                    variant={newSerial.productId === target.productId ? "default" : "outline"}
                    className="h-auto min-h-12 justify-start py-2 text-left whitespace-normal"
                    onClick={() => setNewSerial({ ...newSerial, productId: target.productId })}
                  >
                    <span>
                      {target.sku} <span className="font-normal opacity-80">{target.description}</span>
                    </span>
                  </Button>
                ))}
              </div>
            </div>
          )}
          {chosen && (
            <p className="flex items-center gap-3 text-xl font-semibold text-primary">
              <ScanLineIcon className="size-7 shrink-0" />
              <span>
                Scan it again to add it as a new {chosen.sku} <span className="font-normal">{chosen.description}</span>
              </span>
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={newSerial.productId === null || saving}
              onClick={() => void save(newSerial.code, newSerial.productId ?? undefined)}
            >
              Add as typed
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setNewSerial(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {last && (
        <p className={cn("flex items-center gap-2 text-sm", last.ok ? "text-primary" : "text-destructive")} role="status">
          {last.ok ? <CheckCircle2Icon className="size-4 shrink-0" /> : <XCircleIcon className="size-4 shrink-0" />}
          {last.text}
        </p>
      )}
    </div>
  )
}

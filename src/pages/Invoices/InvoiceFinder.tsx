import { useQueryClient } from "@tanstack/react-query"
import { CheckIcon, SearchIcon, SlidersHorizontalIcon } from "lucide-react"
import { useState, type FormEvent, type ReactNode } from "react"

import { useFormat, useSettings } from "@/app/settings"
import { StatusPill } from "@/components/StatusPill"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import { useBranchName } from "@/pages/Admin/api"
import { typeLabels } from "@/pages/Quotations/types"

import { findInvoices, useInvoiceFinder } from "./api"
import type { FoundInvoice, FoundInvoiceLine, FoundUnit, InvoiceFinderParams, InvoicePick } from "./types"

// Finding the invoice an item was sold on, from whatever the customer remembers (finalized invoices only, of any age,
// the old system's too). InvoiceLookup is the quick box: one exact number, usually a scanned serial. InvoiceFinderDialog
// is Advanced search: any details together, and a card per matching invoice to pick the item from. Used by the screens
// that take an item back (repair received notes); the server lets in their permissions (invoices.find.ts).

const MIN_TEXT = 3

// ─── Quick lookup ───

interface InvoiceLookupProps {
  onPick: (pick: InvoicePick) => void
}

// One number that leads straight to the sale. A serial that is one unit on one invoice is picked at once; anything else
// (an invoice number, a pallet, several matches) opens Advanced search with the results, to pick the item there.
export function InvoiceLookup({ onPick }: InvoiceLookupProps) {
  const queryClient = useQueryClient()
  const [text, setText] = useState("")
  const [searching, setSearching] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [dialog, setDialog] = useState<{ initial: InvoiceFinderParams | null } | null>(null)

  const lookUp = async () => {
    const reference = text.trim()
    if (reference.length < MIN_TEXT) {
      setMessage(`Type or scan at least ${MIN_TEXT} characters`)
      return
    }
    const params: InvoiceFinderParams = { reference }
    setSearching(true)
    setMessage(null)
    try {
      // Through the query cache, so the dialog opened with the same search shows these results without asking again.
      const found = await queryClient.fetchQuery({ queryKey: ["invoices", "find", params], queryFn: () => findInvoices(params) })
      const direct = found.invoices.length === 1 ? onlyMatchedUnit(found.invoices[0]!) : null
      if (direct) {
        onPick(direct)
        setText("")
      } else if (found.invoices.length === 0) {
        setMessage(`No finalized invoice has "${reference}". Check the number, or use Advanced search.`)
      } else {
        setDialog({ initial: params })
      }
    } catch (error) {
      setMessage(`Could not search: ${error instanceof Error ? error.message : String(error)}`)
    } finally {
      setSearching(false)
    }
  }

  return (
    <div className="space-y-2">
      {/* Not a <form>: it sits inside the record's form, and forms can't nest. Enter (or a scanner's) searches. */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return
            // Enter would submit the record's form.
            event.preventDefault()
            void lookUp()
          }}
          placeholder="Serial, invoice, quotation or delivery note number"
          aria-label="Serial or document number"
          className="sm:flex-1"
        />
        <Button type="button" disabled={searching} onClick={() => void lookUp()}>
          <SearchIcon />
          {searching ? "Searching…" : "Find"}
        </Button>
        <Button type="button" variant="soft" onClick={() => setDialog({ initial: null })}>
          <SlidersHorizontalIcon />
          Advanced search
        </Button>
      </div>
      {message && <p className="text-sm text-muted-foreground">{message}</p>}
      <InvoiceFinderDialog
        open={dialog !== null}
        onOpenChange={(open) => !open && setDialog(null)}
        initial={dialog?.initial ?? null}
        onPick={(pick) => {
          onPick(pick)
          setText("")
          setDialog(null)
        }}
      />
    </div>
  )
}

// The pick when exactly one unit of the invoice matched (a serial, or an accessory's): nothing left to choose.
function onlyMatchedUnit(invoice: FoundInvoice): InvoicePick | null {
  const matched = invoice.lines.flatMap((line) => line.units.filter((unit) => unit.matched).map((unit) => ({ invoice, line, unit })))
  const matchedCount = invoice.lines.reduce((sum, line) => sum + line.matchedCount, 0)
  return matched.length === 1 && matchedCount === 1 ? matched[0]! : null
}

// ─── Advanced search ───

interface InvoiceFinderDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  // A search to show at once (the quick box's); null starts empty.
  initial: InvoiceFinderParams | null
  onPick: (pick: InvoicePick) => void
}

export function InvoiceFinderDialog({ open, onOpenChange, initial, onPick }: InvoiceFinderDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] grid-rows-[auto_auto_minmax(0,1fr)] sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Find the invoice</DialogTitle>
          <DialogDescription>
            Fill in whatever the customer remembers. Every detail must match, so each one narrows the list. Only finalized invoices.
          </DialogDescription>
        </DialogHeader>
        {/* Inside DialogContent, which mounts only while open: every opening starts afresh. */}
        <FinderBody initial={initial} onPick={onPick} />
      </DialogContent>
    </Dialog>
  )
}

const emptyFields = { number: "", customer: "", product: "", from: "", to: "", amount: "" }
type Fields = typeof emptyFields

function FinderBody({ initial, onPick }: { initial: InvoiceFinderParams | null; onPick: (pick: InvoicePick) => void }) {
  const [fields, setFields] = useState<Fields>({ ...emptyFields, number: initial?.reference ?? initial?.number ?? "" })
  const [params, setParams] = useState<InvoiceFinderParams | null>(initial)
  const [problem, setProblem] = useState<string | null>(null)
  const results = useInvoiceFinder(params)

  const set = (name: keyof Fields) => (event: { target: { value: string } }) => setFields((current) => ({ ...current, [name]: event.target.value }))

  const search = (event: FormEvent) => {
    event.preventDefault()
    // A dialog's portal is outside the page's form in the DOM, but React passes the submit event up to it.
    event.stopPropagation()
    const checked = paramsOf(fields)
    setProblem(typeof checked === "string" ? checked : null)
    if (typeof checked !== "string") setParams(checked)
  }

  return (
    <>
      <form onSubmit={search} className="grid gap-3 sm:grid-cols-6">
        <FinderField label="Serial or document number" className="sm:col-span-3">
          <Input value={fields.number} onChange={set("number")} placeholder="e.g. 2630107340749715, IN26DEC01000014" />
        </FinderField>
        <FinderField label="Customer" className="sm:col-span-3">
          <Input value={fields.customer} onChange={set("customer")} placeholder="Name, code or phone, e.g. 0771234567" />
        </FinderField>
        <FinderField label="Product" className="sm:col-span-2">
          <Input value={fields.product} onChange={set("product")} placeholder="Name or SKU, e.g. inverter" />
        </FinderField>
        <FinderField label="Bought from">
          <Input type="date" value={fields.from} onChange={set("from")} />
        </FinderField>
        <FinderField label="Bought until">
          <Input type="date" value={fields.to} onChange={set("to")} />
        </FinderField>
        <FinderField label="Invoice total" className="sm:col-span-2">
          <div className="flex gap-2">
            <Input value={fields.amount} onChange={set("amount")} inputMode="decimal" placeholder="e.g. 245,000.00" />
            <Button type="submit">
              <SearchIcon />
              Search
            </Button>
          </div>
        </FinderField>
        {problem && <p className="text-sm text-destructive sm:col-span-6">{problem}</p>}
      </form>

      <div className="min-h-0 space-y-3 overflow-auto">
        {params === null ? null : results.isPending ? (
          <p className="text-sm text-muted-foreground">Searching…</p>
        ) : results.isError ? (
          <p className="text-sm text-destructive">Could not search: {results.error.message}</p>
        ) : results.data.invoices.length === 0 ? (
          <p className="text-sm text-muted-foreground">No finalized invoice matches all of these. Try fewer details, or part of a name or number.</p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              {results.data.total > results.data.invoices.length
                ? `${results.data.total.toLocaleString()} invoices match; the newest ${results.data.invoices.length} are shown. Add another detail to narrow them down.`
                : `${results.data.total} ${results.data.total === 1 ? "invoice matches" : "invoices match"}. Pick the customer's item.`}
            </p>
            {results.data.invoices.map((invoice) => (
              <FoundInvoiceCard key={invoice.id} invoice={invoice} onPick={onPick} />
            ))}
          </>
        )}
      </div>
    </>
  )
}

function FinderField({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    // A <label> around the input ties them together without ids.
    <Label className={cn("flex-col items-stretch gap-1.5", className)}>
      <span>{label}</span>
      {children}
    </Label>
  )
}

// The search the fields ask for, or what is wrong with them.
function paramsOf(fields: Fields): InvoiceFinderParams | string {
  const text = (value: string) => value.trim() || undefined
  const params: InvoiceFinderParams = {
    number: text(fields.number),
    customer: text(fields.customer),
    product: text(fields.product),
    from: fields.from || undefined,
    to: fields.to || undefined,
    amount: text(fields.amount)?.replace(/,/g, ""),
  }
  if (Object.values(params).every((value) => value === undefined)) return "Fill in at least one detail"
  if ([params.number, params.customer, params.product].some((value) => value !== undefined && value.length < MIN_TEXT)) {
    return `Type at least ${MIN_TEXT} characters of a number, name or product`
  }
  if (params.from && params.to && params.from > params.to) return "“Bought from” must be on or before “Bought until”"
  if (params.amount !== undefined && !/^\d{1,12}(\.\d{1,2})?$/.test(params.amount)) return "Type the invoice total as a number, e.g. 245000.50"
  return params
}

// ─── An invoice's card ───

function FoundInvoiceCard({ invoice, onPick }: { invoice: FoundInvoice; onPick: (pick: InvoicePick) => void }) {
  const format = useFormat()
  const branchName = useBranchName(invoice.branchId)
  const { deliveryNote } = invoice

  return (
    <div className="rounded-lg border bg-card shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b bg-linear-to-r from-chart-1/10 to-transparent px-4 py-3">
        <div className="min-w-0 space-y-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-mono font-semibold">{invoice.invoiceNumber}</span>
            {invoice.finalizedAt && <span className="text-sm text-muted-foreground">{format.date(invoice.finalizedAt)}</span>}
            {invoice.type !== "sales" && <StatusPill tone="info">{typeLabels[invoice.type]}</StatusPill>}
            {invoice.isImported && <StatusPill>Old system</StatusPill>}
          </p>
          <p className="text-sm">
            <span className="font-medium">{invoice.customer.name}</span>
            <span className="text-muted-foreground"> · {invoice.customer.code}</span>
            {invoice.customer.phones.length > 0 && <span className="text-muted-foreground"> · {invoice.customer.phones.join(", ")}</span>}
          </p>
          <p className="text-xs text-muted-foreground">
            {[
              invoice.quotation && `Quotation ${invoice.quotation.quotationNumber}`,
              deliveryNote && `Delivery note ${deliveryNote.deliveryNoteNumber}${deliveryNote.issuedAt ? `, issued ${format.date(deliveryNote.issuedAt)}` : ""}`,
              invoice.salesOrder && `Order ${invoice.salesOrder.orderNumber}`,
              invoice.warrantyClaim && `Replacement for ${invoice.warrantyClaim.troubleshootNumber}`,
              branchName,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <p className="text-right">
          <span className="block text-xs text-muted-foreground">Invoice total</span>
          <span className="font-semibold tabular-nums">{format.money(invoice.grandTotal)}</span>
        </p>
      </div>
      <ul className="divide-y">
        {invoice.lines.map((line) => (
          <FoundLine key={line.id} line={line} onPick={(unit) => onPick({ invoice, line, unit })} />
        ))}
        {/* An invoice imported from the old system with its header only: it is picked as a whole, the item typed. */}
        {invoice.lines.length === 0 && (
          <li className="space-y-2 px-4 py-3">
            <p className="text-sm text-muted-foreground">No products are recorded on this invoice: pick it, then type the item.</p>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground">Pick</span>
              <Button type="button" size="sm" variant="outline" onClick={() => onPick({ invoice, line: null, unit: null })}>
                <CheckIcon />
                This invoice
              </Button>
            </div>
          </li>
        )}
      </ul>
    </div>
  )
}

// One product of the invoice: what was bought, for how much, its warranty, and its units to pick from. A line without
// units (a product without serials, or sold before serials were recorded) is picked as a whole.
function FoundLine({ line, onPick }: { line: FoundInvoiceLine; onPick: (unit: FoundUnit | null) => void }) {
  const format = useFormat()
  const { data: settings } = useSettings()
  // Today in the company's timezone, as YYYY-MM-DD like the warranty end.
  const today = new Date().toLocaleDateString("en-CA", { timeZone: settings?.timezone })
  const hidden = line.unitCount - line.units.length

  return (
    <li className="space-y-2 px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{line.product.sku}</p>
          <p className="text-sm">{line.description}</p>
        </div>
        <div className="flex items-center gap-3">
          {line.warrantyEndsAt === null ? (
            <StatusPill>No warranty</StatusPill>
          ) : line.warrantyEndsAt >= today ? (
            <StatusPill tone="good" dot>
              Warranty until {format.date(line.warrantyEndsAt)}
            </StatusPill>
          ) : (
            <StatusPill tone="bad" dot>
              Warranty ended {format.date(line.warrantyEndsAt)}
            </StatusPill>
          )}
          <span className="text-sm whitespace-nowrap tabular-nums">
            {line.quantity} × {format.money(line.unitPrice)} = <span className="font-medium">{format.money(line.lineTotal)}</span>
          </span>
        </div>
      </div>
      {/* Every line ends the same way: what to pick from it. A serial-numbered product is picked by its unit (the ones
          matching the search are filled in), any other as the product. */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground">Pick</span>
        {line.unitCount === 0 ? (
          <Button type="button" size="sm" variant="outline" onClick={() => onPick(null)}>
            <CheckIcon />
            This product
          </Button>
        ) : (
          line.units.map((unit) => (
            <Button
              key={unit.id}
              type="button"
              size="sm"
              variant={unit.matched ? "default" : "outline"}
              aria-label={`Pick unit ${unit.serialNumber}`}
              onClick={() => onPick(unit)}
            >
              <CheckIcon />
              <span className="font-mono">{unit.serialNumber}</span>
            </Button>
          ))
        )}
        {hidden > 0 && (
          <span className="text-xs text-muted-foreground">
            {hidden} more not shown{line.matchedCount > line.units.length && `, ${line.matchedCount} matched in all`}. Search the
            unit&apos;s serial to pick one of them.
          </span>
        )}
      </div>
    </li>
  )
}

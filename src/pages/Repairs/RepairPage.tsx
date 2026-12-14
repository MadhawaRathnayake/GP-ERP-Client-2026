import {
  BanIcon,
  BanknoteIcon,
  CalendarIcon,
  CheckCircle2Icon,
  CheckIcon,
  ClipboardListIcon,
  FingerprintIcon,
  ListChecksIcon,
  PackageIcon,
  PencilIcon,
  ReceiptIcon,
  RotateCcwIcon,
  Trash2Icon,
  UserIcon,
  XCircleIcon,
} from "lucide-react"
import { useState } from "react"
import { useParams } from "react-router-dom"

import { useCan } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { DetailCard, DetailSkeleton, Field, StatTile } from "@/components/DetailCard"
import { DocumentLink } from "@/components/DocumentLink"
import { LifecycleBar } from "@/components/LifecycleBar"
import { QueryError } from "@/components/StatusView"
import { StatusPill, type PillTone } from "@/components/StatusPill"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, PdfButtons, TopBarButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { useBranchName } from "@/pages/Admin/api"
import { ReasonButton } from "@/pages/InternalRequisitions/InternalRequisitionPage"
import { InvoiceStatusLabel } from "@/pages/MoneyDocuments/Invoices/InvoicesPage"
import { invoiceNumberOf, isCancelled } from "@/pages/MoneyDocuments/Invoices/types"
import { ConfirmButton } from "@/pages/MoneyDocuments/Quotations/QuotationPage"
import { fetchRepairReceivedNote, useCancelRepairReceivedNote, useReopenRepairReceivedNote } from "@/pages/RepairReceivedNotes/api"
import { JobHistoryCard } from "@/pages/RepairReceivedNotes/RepairReceivedNotePage"
import { isCancellable, isReopenable as isJobReopenable, jobLifecycle, statusLabels as jobStatusLabels } from "@/pages/RepairReceivedNotes/types"
import { scanFeedback } from "@/pages/SerialItems/scan"
import { ScanInput } from "@/pages/SerialItems/ScanInput"

import { useCompleteRepair, useReleaseRepairSerial, useRepair, useReopenRepair, useScanRepairSerial } from "./api"
import { canInvoice, isEditable, isReopenable, missingUnits, repairCustomerName, statusLabels, type Repair } from "./types"

const statusTones: Record<Repair["status"], PillTone> = { inProgress: "info", completed: "good", issued: "good", cancelled: "bad" }

export function RepairPage() {
  const { id = "" } = useParams()
  const can = useCan()
  const format = useFormat()
  const { data: repair, isPending, isError, error } = useRepair(id)
  const branchName = useBranchName(repair?.branchId)
  const complete = useCompleteRepair()
  const reopen = useReopenRepair()
  const cancelJob = useCancelRepairReceivedNote()
  const reopenJob = useReopenRepairReceivedNote()

  if (isPending || isError) {
    return (
      <div className="mx-auto max-w-6xl">
        <TopBarActions>
          <BackButton to="/repairs" label="Repairs" />
        </TopBarActions>
        {isPending ? <DetailSkeleton label="Loading repair" /> : <QueryError error={error} />}
      </div>
    )
  }

  const { status, repairNumber: number, repairReceivedNote: note } = repair
  const customerName = repairCustomerName(repair)
  // A draft or finalized invoice: while there is one, the job can't be cancelled nor the repair reopened (the server
  // refuses them too); its invoice is cancelled first.
  const liveInvoice = repair.invoices.find((invoice) => !isCancelled(invoice.status))
  const unscanned = missingUnits(repair)
  // What Complete still needs (the server refuses it without them too).
  const completeBlocker =
    repair.serviceCharge === null
      ? "Enter the service charge before completing it (Edit; 0 when there is no charge)."
      : unscanned > 0
        ? `Scan the serials of ${unscanned} more spare part unit(s) before completing it.`
        : null

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <TopBarActions>
        <BackButton to="/repairs" label="Repairs" />
        {isEditable(status) && can("REPAIRS.EDIT") && <TopBarButton to={`/repairs/${repair.id}/edit`} icon={PencilIcon} label="Edit" />}
        {/* A completed repair's parts have left stock: cancelling its job also needs CANCEL_COMPLETED (plan D27). */}
        {isCancellable(note.status) &&
          !liveInvoice &&
          can("REPAIR_RECEIVED_NOTES.CANCEL") &&
          (note.status !== "repairCompleted" || can("REPAIR_RECEIVED_NOTES.CANCEL_COMPLETED")) && (
          <ReasonButton
            icon={BanIcon}
            label="Cancel job"
            title={`Cancel the repair job of ${note.repairReceivedNoteNumber}?`}
            description={`Cancels ${note.repairReceivedNoteNumber} and this repair (e.g. the customer took the item back). Held spare parts go back to stock, and a completed repair's parts come back on hand. It can be reopened later.`}
            destructive
            pending={cancelJob.isPending}
            onConfirm={(reason, close) => cancelJob.mutate({ id: note.id, reason }, { onSuccess: close })}
          />
        )}
        {isJobReopenable(note.status) && can("REPAIR_RECEIVED_NOTES.REOPEN") && (
          <ReasonButton
            icon={RotateCcwIcon}
            label="Reopen job"
            title={`Reopen the repair job of ${note.repairReceivedNoteNumber}?`}
            description="The job goes back to the step it was cancelled at, and its spare parts are held again. A repair cancelled after it was completed comes back in progress: its units are scanned and it is completed again."
            pending={reopenJob.isPending}
            onConfirm={(reason, close) => reopenJob.mutate({ id: note.id, reason }, { onSuccess: close })}
          />
        )}
        {isReopenable(status) && !liveInvoice && can("REPAIRS.REOPEN") && (
          <ReasonButton
            icon={RotateCcwIcon}
            label="Reopen repair"
            title={`Reopen ${number}?`}
            description="The repair goes back in progress so it can be changed: its used spare parts come back on hand, held for it, and its units stay scanned for it."
            pending={reopen.isPending}
            onConfirm={(reason, close) => reopen.mutate({ id: repair.id, reason }, { onSuccess: close })}
          />
        )}
        {isEditable(status) && can("REPAIRS.COMPLETE") &&
          (completeBlocker ? (
            <TopBarButton tone="main" icon={CheckIcon} label="Complete" disabled title={completeBlocker} />
          ) : (
            <ConfirmButton
              icon={CheckIcon}
              label="Complete"
              primary
              title={`Complete ${number}?`}
              description="The spare parts leave their warehouses and the item is ready to go back to the customer. To change it afterwards, reopen it."
              pending={complete.isPending}
              onConfirm={(close) => complete.mutate(repair.id, { onSuccess: close })}
            />
          ))}
        {canInvoice(status) && !liveInvoice && can("REPAIR_INVOICES.CREATE") && (
          <TopBarButton tone="main" to={`/repair-invoices/create?repairId=${repair.id}`} icon={ReceiptIcon} label="Create invoice" />
        )}
        <PdfButtons
          fileName={`${number} ${customerName}.pdf`}
          // The full note (the customer's address and phones) only for users who may see it; the others print without.
          document={() =>
            Promise.all([
              import("./RepairDocument"),
              can("REPAIR_RECEIVED_NOTES.VIEW") ? fetchRepairReceivedNote(String(note.id)) : Promise.resolve(null),
            ]).then(([module, fullNote]) => <module.RepairDocument repair={repair} note={fullNote} />)
          }
        />
      </TopBarActions>

      {/* Profile: the number and customer, then the figures checked first. */}
      <Card className="gap-0 py-0 shadow-card">
        <div className="bg-linear-to-br from-primary/15 via-chart-2/8 to-chart-5/10 p-5 sm:p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-16 max-w-56 min-w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-chart-1/15 px-4 text-chart-1">
              <span className="text-[0.65rem] font-medium tracking-widest uppercase opacity-80">Repair</span>
              <span className="max-w-full truncate font-mono text-lg font-semibold">{number}</span>
            </div>
            <div className="min-w-0 space-y-2">
              <h1 className="truncate text-2xl font-semibold tracking-tight">{customerName}</h1>
              <div className="flex flex-wrap gap-2">
                <StatusPill tone={statusTones[status]} dot>
                  {statusLabels[status]}
                </StatusPill>
                {note.isNonGp && <StatusPill>Bought elsewhere (non-GP)</StatusPill>}
              </div>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 divide-x border-t sm:grid-cols-4">
          <StatTile icon={CalendarIcon} tone="amber" label="Report date" value={format.date(repair.reportDate)} />
          <StatTile icon={UserIcon} tone="violet" label="Technician" value={repair.technician.name} />
          <StatTile icon={PackageIcon} tone="blue" label="Spare parts" value={repair.parts.length} />
          <StatTile
            icon={BanknoteIcon}
            tone="teal"
            label="Service charge"
            value={repair.serviceCharge === null ? <span className="text-muted-foreground">Not entered</span> : format.money(repair.serviceCharge)}
          />
        </div>
      </Card>

      <Card className="p-5 shadow-card sm:p-6">
        <LifecycleBar steps={jobLifecycle({ ...note, events: repair.events })} label={jobStatusLabels[note.status]} />
      </Card>

      {isEditable(status) && completeBlocker && <p className="text-sm text-muted-foreground">{completeBlocker}</p>}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <PartsCard repair={repair} canScan={isEditable(status) && can("REPAIRS.EDIT")} unscanned={unscanned} />
          <DetailCard title="Diagnosis and action" icon={ListChecksIcon} tone="amber" single>
            <Field label="Error description">{repair.errorDescription && <span className="whitespace-pre-line">{repair.errorDescription}</span>}</Field>
            <Field label="Types of repair">
              {repair.repairTypes.length > 0 && (
                <ul className="flex flex-wrap gap-2">
                  {repair.repairTypes.map((type) => (
                    <li key={type} className="rounded-md bg-chart-3/15 px-2.5 py-1 text-sm">
                      {type}
                    </li>
                  ))}
                </ul>
              )}
            </Field>
            {note.status === "cancelled" && <Field label="Reason the job was cancelled">{note.cancelReason}</Field>}
          </DetailCard>
        </div>

        <div className="space-y-5">
          <DetailCard title="Item received" icon={ClipboardListIcon} tone="teal" single>
            <Field label="Repair received note">
              <DocumentLink permission="REPAIR_RECEIVED_NOTES.VIEW" to={`/repair-received-notes/${note.id}`}>
                {note.repairReceivedNoteNumber}
              </DocumentLink>
            </Field>
            <Field label="Customer">
              {note.customer ? (
                <>
                  <DocumentLink permission="CUSTOMERS.VIEW" to={`/customers/${note.customer.id}`}>
                    {note.customer.code}
                  </DocumentLink>{" "}
                  {note.customer.name}
                </>
              ) : (
                <>
                  {note.customerName}
                  {note.customerPhone && (
                    <a href={`tel:${note.customerPhone}`} className="block text-primary hover:underline">
                      {note.customerPhone}
                    </a>
                  )}
                </>
              )}
            </Field>
            {note.requesterName && <Field label="Brought in by">{note.requesterName}</Field>}
            <Field label="Items">
              <ul className="space-y-0.5">
                {note.items.map((item, index) => (
                  <li key={index}>
                    {item.model}
                    {item.serialNumber && <span className="ml-2 font-mono text-xs text-muted-foreground">{item.serialNumber}</span>}
                  </li>
                ))}
              </ul>
            </Field>
            <Field label="Received">{format.dateTime(note.receivedAt)}</Field>
            <Field label="Sold on">
              {note.oldInvoiceNumber &&
                (note.oldInvoiceId ? (
                  <DocumentLink permission="INVOICES.VIEW" to={`/invoices/${note.oldInvoiceId}`}>
                    {note.oldInvoiceNumber}
                  </DocumentLink>
                ) : (
                  <span className="font-mono">{note.oldInvoiceNumber}</span>
                ))}
            </Field>
            <Field label="Initial observations">
              {note.initialObservations && <span className="whitespace-pre-line">{note.initialObservations}</span>}
            </Field>
          </DetailCard>
          {repair.invoices.length > 0 && (
            <DetailCard title="Invoice" icon={ReceiptIcon} tone="blue" single>
              {repair.invoices.map((invoice) => (
                <Field key={invoice.id} label={isCancelled(invoice.status) ? "Cancelled invoice" : "Invoice"}>
                  <DocumentLink permission="REPAIR_INVOICES.VIEW" to={`/repair-invoices/${invoice.id}`}>
                    {invoiceNumberOf(invoice)}
                  </DocumentLink>
                  <span className="ml-2 tabular-nums">{format.money(invoice.grandTotal)}</span>
                  <span className="block text-sm">
                    <InvoiceStatusLabel invoice={invoice} />
                  </span>
                </Field>
              ))}
            </DetailCard>
          )}
          <DetailCard title="Record" icon={FingerprintIcon} tone="violet" single>
            <Field label="Repair number">
              <span className="font-mono">{number}</span>
            </Field>
            <Field label="Branch">{branchName}</Field>
            <Field label="Created">
              {format.dateTime(repair.createdAt)}
              {repair.creator && ` by ${repair.creator.name}`}
            </Field>
            {repair.completedAt && (
              <Field label="Completed">
                {format.dateTime(repair.completedAt)}
                {repair.completer && ` by ${repair.completer.name}`}
              </Field>
            )}
          </DetailCard>
          <JobHistoryCard events={repair.events} />
        </div>
      </div>
    </div>
  )
}

// The spare parts, each from its warehouse. A serial-tracked part needs a unit scanned for each one before the repair
// is completed; while it is in progress, units are scanned here (a scanner types like a keyboard) and saved at once.
function PartsCard({ repair, canScan, unscanned }: { repair: Repair; canScan: boolean; unscanned: number }) {
  const scan = useScanRepairSerial()
  const release = useReleaseRepairSerial()
  const [last, setLast] = useState<{ ok: boolean; text: string } | null>(null)
  const hasSerialParts = repair.parts.some((part) => part.product.trackingType === "serial")

  const onScan = (code: string) =>
    scan.mutate(
      { id: repair.id, code },
      {
        onSuccess: (unit) => {
          scanFeedback(true)
          setLast({ ok: true, text: `${unit.serialNumber} (${unit.sku}) added` })
        },
        onError: (scanError) => {
          scanFeedback(false)
          setLast({ ok: false, text: scanError.message })
        },
      },
    )

  return (
    <Card className="gap-0 py-0 shadow-card">
      <div className="flex items-center gap-3 border-b bg-linear-to-r from-chart-1/10 to-transparent px-5 py-3">
        <span className="flex size-8 items-center justify-center rounded-lg bg-chart-1/15 text-chart-1">
          <PackageIcon className="size-4" />
        </span>
        <h2 className="font-medium">Spare parts</h2>
      </div>
      {canScan && hasSerialParts && (
        <div className="space-y-2 border-b px-5 py-4">
          <ScanInput
            onScan={onScan}
            disabled={scan.isPending || unscanned === 0}
            placeholder={unscanned === 0 ? "Every unit is scanned" : "Scan a spare part's serial or accessory serial"}
          />
          <p className={cn("text-sm font-medium", unscanned === 0 && "text-primary")}>
            {unscanned === 0 ? "Every unit is scanned." : `${unscanned} unit(s) still to scan`}
          </p>
          {last && (
            <p className={cn("flex items-center gap-2 text-sm", last.ok ? "text-primary" : "text-destructive")} role="status">
              {last.ok ? <CheckCircle2Icon className="size-4" /> : <XCircleIcon className="size-4" />}
              {last.text}
            </p>
          )}
        </div>
      )}
      {repair.parts.length === 0 ? (
        <p className="px-5 py-4 text-sm text-muted-foreground">No spare parts used.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10 pl-5">#</TableHead>
              <TableHead>Product</TableHead>
              <TableHead>From warehouse</TableHead>
              <TableHead className="text-right">Quantity</TableHead>
              <TableHead className="pr-5">Serial numbers</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {repair.parts.map((part) => (
              <TableRow key={part.id}>
                <TableCell className="pl-5 align-top">{part.lineNo}</TableCell>
                <TableCell className="max-w-64 align-top whitespace-normal">
                  <DocumentLink permission="PRODUCTS.VIEW" to={`/products/${part.productId}`}>
                    {part.product.sku}
                  </DocumentLink>
                  <span className="block text-sm">{part.product.title}</span>
                </TableCell>
                <TableCell className="align-top">{part.warehouse.name}</TableCell>
                <TableCell className="text-right align-top tabular-nums">{part.quantity}</TableCell>
                <TableCell className="pr-5 align-top">
                  {part.product.trackingType === "quantity" ? (
                    <span className="text-muted-foreground">Not serial-numbered</span>
                  ) : (
                    <div className="space-y-1">
                      <span className={cn("text-xs font-medium", part.units.length < part.quantity ? "text-destructive" : "text-primary")}>
                        {part.units.length} / {part.quantity} scanned
                      </span>
                      <ul className="space-y-0.5">
                        {part.units.map((unit) => (
                          <li key={unit.serialItemId} className="flex items-center gap-1">
                            <DocumentLink permission="SERIAL_ITEMS.VIEW" to={`/serial-items/${unit.serialItemId}`}>
                              {unit.serialNumber}
                            </DocumentLink>
                            {canScan && (
                              <Button
                                type="button"
                                size="icon-xs"
                                variant="ghost"
                                className="text-destructive"
                                aria-label={`Take ${unit.serialNumber} off`}
                                disabled={release.isPending}
                                onClick={() =>
                                  release.mutate(
                                    { id: repair.id, serialItemId: unit.serialItemId },
                                    { onSuccess: () => setLast({ ok: true, text: `${unit.serialNumber} taken off` }) },
                                  )
                                }
                              >
                                <Trash2Icon />
                              </Button>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Card>
  )
}

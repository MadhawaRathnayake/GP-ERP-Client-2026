import {
  BanIcon,
  CheckIcon,
  PencilIcon,
  ReceiptIcon,
  RotateCcwIcon,
  Trash2Icon,
} from "lucide-react"
import type { ReactNode } from "react"
import { Link, useParams } from "react-router-dom"
import { toast } from "sonner"

import { useCan } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { DetailSkeleton, Empty } from "@/components/DetailCard"
import { DocumentLink } from "@/components/DocumentLink"
import { LifecycleBar } from "@/components/LifecycleBar"
import { QueryError } from "@/components/StatusView"
import { StatusPill, type PillTone } from "@/components/StatusPill"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, PdfButtons, TopBarButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { useBranchName } from "@/pages/Admin/api"
import { ReasonButton } from "@/pages/InternalRequisitions/InternalRequisitionPage"
import { company } from "@/pages/MoneyDocuments/PurchaseOrders/types"
import { InvoiceStatusLabel } from "@/pages/MoneyDocuments/Invoices/InvoicesPage"
import { invoiceNumberOf, isCancelled } from "@/pages/MoneyDocuments/Invoices/types"
import { ConfirmButton } from "@/pages/MoneyDocuments/Quotations/QuotationPage"
import { fetchRepairReceivedNote, useCancelRepairReceivedNote, useReopenRepairReceivedNote } from "@/pages/RepairReceivedNotes/api"
import { JobHistoryCard } from "@/pages/RepairReceivedNotes/RepairReceivedNotePage"
import { isCancellable, isReopenable as isJobReopenable, jobLifecycle, statusLabels as jobStatusLabels } from "@/pages/RepairReceivedNotes/types"
import { SerialScanner, type ScanTarget } from "@/pages/SerialItems/SerialScanner"

import { useCompleteRepair, useReleaseRepairSerial, useRepair, useReopenRepair, useScanRepairSerial } from "./api"
import { canInvoice, isEditable, isReopenable, missingUnits, repairCustomerName, statusLabels, type Repair } from "./types"

const backCardClass = "absolute inset-x-0 top-0 h-14 overflow-hidden rounded-2xl shadow-md shadow-primary/20"

const backCardFadeClass = "h-full bg-linear-to-r from-transparent via-card/35 to-card/70"

const glassCardClass =
  "relative gap-0 overflow-hidden border-white/60 bg-card/75 py-0 shadow-2xl shadow-primary/15 inset-shadow-sm inset-shadow-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-card/70 dark:shadow-black/40 dark:inset-shadow-white/10"

const glassEdgeClass =
  "pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent"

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
            // Looks disabled but still answers a click with what is missing (a disabled button can't be clicked).
            <TopBarButton
              tone="main"
              icon={CheckIcon}
              label="Complete"
              aria-disabled
              className="opacity-50"
              title={completeBlocker}
              onClick={() => toast.error(completeBlocker)}
            />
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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Repair {number}</h1>
        <div className="flex flex-wrap gap-2">
          {note.isNonGp && <StatusPill>Bought elsewhere (non-GP)</StatusPill>}
          <StatusPill tone={statusTones[status]} dot>
            {statusLabels[status]}
          </StatusPill>
        </div>
      </div>

      <Card className="p-5 shadow-card sm:p-6">
        <LifecycleBar steps={jobLifecycle({ ...note, events: repair.events })} label={jobStatusLabels[note.status]} />
      </Card>

      {isEditable(status) && completeBlocker && <p className="text-sm text-muted-foreground">{completeBlocker}</p>}

      <div className="relative pt-3">
        <div aria-hidden className={cn(backCardClass, statusBand(status))}>
          <div className={backCardFadeClass} />
        </div>

        <Card className={glassCardClass}>
          <div className={glassEdgeClass} />
          <div className="flex flex-col gap-6 p-5 text-sm sm:p-8">
            {/* Letterhead, as on the printed repair report: the logo and the company on the left; the repair's details and
                the customer on the right. */}
            <div className="flex flex-col gap-6 sm:flex-row sm:justify-between">
              <div className="space-y-4">
                <img src="/document-logo.png" alt="Gunda Power" className="w-48 sm:w-60" />
                <address className="text-xs leading-relaxed not-italic text-muted-foreground">
                  {company.map((line) => (
                    <span key={line} className="block">
                      {line}
                    </span>
                  ))}
                </address>
              </div>
              <div className="space-y-4 sm:w-80">
                <div>
                  <h2 className="mb-2 text-base font-semibold tracking-wide">REPAIR REPORT</h2>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
                    <dt className="text-muted-foreground">Repair Number</dt>
                    <dd className="text-right">{number}</dd>
                    <dt className="text-muted-foreground">Report Date</dt>
                    <dd className="text-right">{format.date(repair.reportDate)}</dd>
                    <dt className="text-muted-foreground">RRN No.</dt>
                    <dd className="text-right">
                      <DocumentLink permission="REPAIR_RECEIVED_NOTES.VIEW" to={`/repair-received-notes/${note.id}`}>
                        {note.repairReceivedNoteNumber}
                      </DocumentLink>
                    </dd>
                    <dt className="text-muted-foreground">Technician Name</dt>
                    <dd className="text-right">{repair.technician.name}</dd>
                  </dl>
                </div>
                <div>
                  <p className="mb-1.5 text-xs text-muted-foreground">Customer Details</p>
                  <div className="rounded-md border border-foreground/60 px-3 py-2.5 text-xs leading-relaxed">
                    {note.customer ? (
                      <p className="font-medium">
                        <DocumentLink permission="CUSTOMERS.VIEW" to={`/customers/${note.customer.id}`}>
                          {note.customer.code}
                        </DocumentLink>{" "}
                        {note.customer.name}
                      </p>
                    ) : (
                      <>
                        <p className="font-medium">{note.customerName}</p>
                        {note.customerPhone && (
                          <a href={`tel:${note.customerPhone}`} className="block text-primary hover:underline">
                            {note.customerPhone}
                          </a>
                        )}
                      </>
                    )}
                    {note.requesterName && <p className="mt-1.5">Brought in by: {note.requesterName}</p>}
                  </div>
                </div>
              </div>
            </div>

            <section className="space-y-2">
              <h3 className="text-xs font-semibold">Product Details</h3>
              <dl className="grid grid-cols-[minmax(8rem,12rem)_1fr] border text-xs [&>*]:border-b [&>*]:px-3 [&>*]:py-2 [&>dt]:border-r [&>dt]:font-medium">
                <dt>Item of Repair</dt>
                <dd>
                  {note.items.map((item, index) => (
                    <span key={index} className="block">
                      {item.model}
                      {item.serialNumber && <span className="ml-2 font-mono text-muted-foreground">{item.serialNumber}</span>}
                    </span>
                  ))}
                </dd>
                <dt>Old Invoice Number</dt>
                <dd>
                  {note.oldInvoiceNumber ? (
                    note.oldInvoiceId ? (
                      <DocumentLink permission="INVOICES.VIEW" to={`/invoices/${note.oldInvoiceId}`}>
                        {note.oldInvoiceNumber}
                      </DocumentLink>
                    ) : (
                      note.oldInvoiceNumber
                    )
                  ) : (
                    "N/A"
                  )}
                </dd>
                <dt>Received</dt>
                <dd>{format.dateTime(note.receivedAt)}</dd>
                <dt className="border-b-0!">Initial Observations</dt>
                <dd className="border-b-0! whitespace-pre-line">{note.initialObservations || "N/A"}</dd>
              </dl>
            </section>

            <section className="space-y-2 rounded-md border p-4 text-xs">
              <h3 className="font-semibold">Diagnosis & Action</h3>
              <div className="grid gap-1 sm:grid-cols-[10rem_1fr]">
                <p className="font-medium">Error Description:</p>
                <p className="whitespace-pre-line">{repair.errorDescription || "N/A"}</p>
                <p className="font-medium">{repair.repairTypes.length > 1 ? "Types of Repair:" : "Type of Repair:"}</p>
                {repair.repairTypes.length === 0 ? (
                  <p>N/A</p>
                ) : (
                  <ol className={cn(repair.repairTypes.length > 1 && "list-decimal pl-4")}>
                    {repair.repairTypes.map((type) => (
                      <li key={type}>{type}</li>
                    ))}
                  </ol>
                )}
              </div>
            </section>

            <SpareParts repair={repair} canScan={isEditable(status) && can("REPAIRS.EDIT")} unscanned={unscanned} />

            <dl className="ml-auto grid w-full max-w-xs grid-cols-[1fr_auto] gap-x-6 text-xs">
              <dt className="text-right font-semibold uppercase">Service charge (without VAT)</dt>
              <dd className="text-right tabular-nums">
                {repair.serviceCharge === null ? <span className="font-medium text-destructive">Not entered</span> : format.money(repair.serviceCharge)}
                {isEditable(status) && can("REPAIRS.EDIT") && (
                  <Button asChild variant="link" size="sm" className="ml-2 h-auto p-0 text-xs">
                    <Link to={`/repairs/${repair.id}/edit`}>
                      <PencilIcon className="size-3" />
                      Edit
                    </Link>
                  </Button>
                )}
              </dd>
            </dl>

            {note.status === "cancelled" && (
              <div className="rounded-md border border-destructive bg-destructive/5 p-4 text-xs text-destructive">
                <p className="font-semibold">Status: CANCELLED</p>
                {note.cancelReason && <p className="whitespace-pre-line">Reason: {note.cancelReason}</p>}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* What the printed report leaves out: for staff. */}
      <Card className="gap-0 p-5 text-sm shadow-card">
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          <Info label="Repair status">{statusLabels[status]}</Info>
          <Info label="Job status">{jobStatusLabels[note.status]}</Info>
          <Info label="Invoices">
            {repair.invoices.length > 0 &&
              repair.invoices.map((invoice) => (
                <span key={invoice.id} className="block">
                  <DocumentLink permission="REPAIR_INVOICES.VIEW" to={`/repair-invoices/${invoice.id}`}>
                    {invoiceNumberOf(invoice)}
                  </DocumentLink>
                  <span className="ml-2 tabular-nums">{format.money(invoice.grandTotal)}</span>{" "}
                  <InvoiceStatusLabel invoice={invoice} />
                </span>
              ))}
          </Info>
          <Info label="Branch">{branchName}</Info>
          <Info label="Created">
            {format.dateTime(repair.createdAt)}
            {repair.creator && ` by ${repair.creator.name}`}
          </Info>
          <Info label="Modified">{repair.modifiedAt && format.dateTime(repair.modifiedAt)}</Info>
          {repair.completedAt && (
            <Info label="Completed">
              {format.dateTime(repair.completedAt)}
              {repair.completer && ` by ${repair.completer.name}`}
            </Info>
          )}
        </dl>
      </Card>

      <JobHistoryCard events={repair.events} />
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

// Same colours as the status pill.
function statusBand(status: Repair["status"]) {
  if (status === "cancelled") return "bg-destructive"
  if (status === "inProgress") return "bg-status-open"
  return "bg-status-confirmed"
}

// The spare parts, each from its warehouse. A serial-tracked part needs a unit scanned for each one before the repair
// is completed, and any part may have some; while it is in progress, units are scanned here and saved at once.
function SpareParts({ repair, canScan, unscanned }: { repair: Repair; canScan: boolean; unscanned: number }) {
  const scan = useScanRepairSerial()
  const release = useReleaseRepairSerial()
  const targets: ScanTarget[] = repair.parts.map((part) => ({
    productId: part.productId,
    sku: part.product.sku,
    description: part.product.title,
    room: part.quantity - part.units.length,
  }))

  const onScan = async (code: string, newSerialProductId?: string) => {
    const unit = await scan.mutateAsync({ id: repair.id, code, newSerialProductId })
    return `${unit.serialNumber} (${unit.sku}) added${unit.isNew ? " as a new serial number" : ""}`
  }

  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold">Spare Parts Used</h3>
      {canScan && repair.parts.length > 0 && (
        <div className="space-y-2 rounded-md border p-4">
          <SerialScanner
            onScan={onScan}
            targets={targets}
            disabled={targets.every((target) => target.room <= 0)}
            placeholder="Scan a spare part's serial or accessory serial"
          />
          <p className={cn("text-sm font-medium", unscanned === 0 && "text-primary")}>
            {unscanned === 0 ? "Every required unit is scanned." : `${unscanned} unit(s) still to scan`}
          </p>
        </div>
      )}
      {repair.parts.length === 0 ? (
        <p className="text-xs text-muted-foreground">No spare parts used.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] border-y text-xs">
            <thead className="border-b font-semibold">
              <tr className="[&>th]:px-2 [&>th]:py-3 [&>th]:text-left">
                <th className="w-10 text-center!">#</th>
                <th>SKU</th>
                <th>Product Name</th>
                <th>From Warehouse</th>
                <th>Serial No.</th>
                <th className="text-right!">Quantity</th>
              </tr>
            </thead>
            <tbody>
              {repair.parts.map((part) => (
                <tr key={part.id} className="border-b align-top last:border-b-0 [&>td]:px-2 [&>td]:py-3">
                  <td className="text-center">{part.lineNo}</td>
                  <td>
                    <DocumentLink permission="PRODUCTS.VIEW" to={`/products/${part.productId}`}>
                      {part.product.sku}
                    </DocumentLink>
                  </td>
                  <td className="whitespace-normal">{part.product.title}</td>
                  <td>{part.warehouse.name}</td>
                  <td>
                    {part.trackingType === "quantity" && part.units.length === 0 ? (
                      canScan ? <span className="text-muted-foreground">Optional</span> : <Empty />
                    ) : (
                      <div className="space-y-1">
                        {part.trackingType === "serial" && (
                          <span className={cn("text-xs font-medium", part.units.length < part.quantity ? "text-destructive" : "text-primary")}>
                            {part.units.length} / {part.quantity} scanned
                          </span>
                        )}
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
                                  onClick={() => release.mutate({ id: repair.id, serialItemId: unit.serialItemId })}
                                >
                                  <Trash2Icon />
                                </Button>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </td>
                  <td className="text-right tabular-nums">{part.quantity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

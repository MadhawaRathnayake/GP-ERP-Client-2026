import { BanIcon, HammerIcon, HistoryIcon, PencilIcon, RotateCcwIcon, WrenchIcon } from "lucide-react"
import { type ReactNode } from "react"
import { useParams } from "react-router-dom"

import { useCan } from "@/app/auth"
import { useFormat, useSettings } from "@/app/settings"
import { DetailCard, DetailSkeleton } from "@/components/DetailCard"
import { DocumentLink } from "@/components/DocumentLink"
import { LifecycleBar } from "@/components/LifecycleBar"
import { QueryError } from "@/components/StatusView"
import { StatusPill, type PillTone } from "@/components/StatusPill"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, PdfButtons, TopBarButton } from "@/components/TopBarButton"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { useBranchName } from "@/pages/Admin/api"
import { ReasonButton } from "@/pages/InternalRequisitions/InternalRequisitionPage"
import { company } from "@/pages/MoneyDocuments/PurchaseOrders/types"
import { ConfirmButton } from "@/pages/MoneyDocuments/Quotations/QuotationPage"

import { useCancelRepairReceivedNote, useConfirmRepair, useRepairReceivedNote, useReopenRepairReceivedNote } from "./api"
import {
  canCreateRepair,
  customerNameOf,
  isCancellable,
  isConfirmable,
  isEditable,
  isReopenable,
  jobActionLabels,
  jobLifecycle,
  statusLabels,
  type RepairJobEvent,
  type RepairReceivedNote,
} from "./types"

const backCardClass = "absolute inset-x-0 top-0 h-14 overflow-hidden rounded-2xl shadow-md shadow-primary/20"

const backCardFadeClass = "h-full bg-linear-to-r from-transparent via-card/35 to-card/70"

const glassCardClass =
  "relative gap-0 overflow-hidden border-white/60 bg-card/75 py-0 shadow-2xl shadow-primary/15 inset-shadow-sm inset-shadow-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-card/70 dark:shadow-black/40 dark:inset-shadow-white/10"

const glassEdgeClass =
  "pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent"

const statusTones: Record<RepairReceivedNote["status"], PillTone> = {
  received: "info",
  repairConfirmed: "good",
  repairCreated: "good",
  repairCompleted: "good",
  issued: "good",
  cancelled: "bad",
}

export function RepairReceivedNotePage() {
  const { id = "" } = useParams()
  const can = useCan()
  const format = useFormat()
  const { data: settings } = useSettings()
  const { data: note, isPending, isError, error } = useRepairReceivedNote(id)
  const branchName = useBranchName(note?.branchId)
  const confirm = useConfirmRepair()
  const cancel = useCancelRepairReceivedNote()
  const reopen = useReopenRepairReceivedNote()

  if (isPending || isError) {
    return (
      <div className="mx-auto max-w-6xl">
        <TopBarActions>
          <BackButton to="/repair-received-notes" label="Repair received notes" />
        </TopBarActions>
        {isPending ? <DetailSkeleton label="Loading repair received note" /> : <QueryError error={error} />}
      </div>
    )
  }

  const { status, repairReceivedNoteNumber: number } = note
  const customerName = customerNameOf(note)
  // Today in the company's timezone, as YYYY-MM-DD like a warranty end.
  const today = new Date().toLocaleDateString("en-CA", { timeZone: settings?.timezone })
  const inWarranty = note.items.filter((item) => item.serialItem?.warrantyEndsAt && item.serialItem.warrantyEndsAt >= today).length
  const customerAddress = note.customer
    ? [note.customer.houseNumber, note.customer.street, note.customer.city, note.customer.district].filter(Boolean).join(", ")
    : ""
  const observations = note.initialObservations?.split("\n").filter((line) => line.trim()) ?? []
  // Who did it and when, e.g. "9 Nov 2026, 10:15 by Nimal".
  const when = (at: string, by: { name: string } | null) => `${format.dateTime(at)}${by ? ` by ${by.name}` : ""}`

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <TopBarActions>
        <BackButton to="/repair-received-notes" label="Repair received notes" />
        {isEditable(status) && can("REPAIR_RECEIVED_NOTES.EDIT") && (
          <TopBarButton to={`/repair-received-notes/${note.id}/edit`} icon={PencilIcon} label="Edit" />
        )}
        {/* A completed repair's parts have left stock: cancelling its job also needs CANCEL_COMPLETED (plan D27). */}
        {isCancellable(status) && can("REPAIR_RECEIVED_NOTES.CANCEL") && (status !== "repairCompleted" || can("REPAIR_RECEIVED_NOTES.CANCEL_COMPLETED")) && (
          <ReasonButton
            icon={BanIcon}
            label="Cancel job"
            title={`Cancel the repair job of ${number}?`}
            description={
              note.repair
                ? `Cancels this note and repair ${note.repair.repairNumber} (e.g. the customer took the item back). Held spare parts go back to stock. It can be reopened later.`
                : "The item is no longer with the technical team (e.g. the customer took it back). It can be reopened later."
            }
            destructive
            pending={cancel.isPending}
            onConfirm={(reason, close) => cancel.mutate({ id: note.id, reason }, { onSuccess: close })}
          />
        )}
        {isReopenable(status) && can("REPAIR_RECEIVED_NOTES.REOPEN") && (
          <ReasonButton
            icon={RotateCcwIcon}
            label="Reopen job"
            title={`Reopen the repair job of ${number}?`}
            description="The job goes back to the step it was cancelled at, with its repair's spare parts held again."
            pending={reopen.isPending}
            onConfirm={(reason, close) => reopen.mutate({ id: note.id, reason }, { onSuccess: close })}
          />
        )}
        {isConfirmable(status) && can("REPAIR_RECEIVED_NOTES.CONFIRM") && (
          <ConfirmButton
            icon={WrenchIcon}
            label="Confirm Repair"
            primary
            title={`Confirm the repair of ${number}?`}
            description="The item will be repaired. The note can't be edited after this."
            pending={confirm.isPending}
            onConfirm={(close) => confirm.mutate(note.id, { onSuccess: close })}
          />
        )}
        {canCreateRepair(status) && !note.repair && can("REPAIRS.CREATE") && (
          <TopBarButton tone="main" to={`/repairs/create?repairReceivedNoteId=${note.id}`} icon={HammerIcon} label="Create repair" />
        )}
        <PdfButtons
          fileName={`${number} ${customerName}.pdf`}
          document={() =>
            import("./RepairReceivedNoteDocument").then((module) => <module.RepairReceivedNoteDocument note={note} />)
          }
        />
      </TopBarActions>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Repair received note {number}</h1>
        <div className="flex flex-wrap gap-2">
          {note.isNonGp && <StatusPill>Bought elsewhere (non-GP)</StatusPill>}
          <StatusPill tone={statusTones[status]} dot>
            {statusLabels[status]}
          </StatusPill>
        </div>
      </div>

      <Card className="p-5 shadow-card sm:p-6">
        <LifecycleBar steps={jobLifecycle({ ...note, receivedBy: note.receivedBy.name })} label={statusLabels[status]} />
      </Card>

      <div className="relative pt-3">
        <div aria-hidden className={cn(backCardClass, statusBand(status))}>
          <div className={backCardFadeClass} />
        </div>

        <Card className={glassCardClass}>
          <div className={glassEdgeClass} />
          <div className="flex flex-col gap-6 p-5 text-sm sm:p-8">
            {/* Letterhead, as on the printed note: the logo and the company on the left; the note's details, the customer
                and who brought it in on the right. */}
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
                  <h2 className="mb-2 text-base font-semibold tracking-wide">REPAIR RECEIVED NOTE</h2>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
                    <dt className="text-muted-foreground">Date Received</dt>
                    <dd className="text-right">{format.dateTime(note.receivedAt)}</dd>
                    <dt className="text-muted-foreground">RRN No #</dt>
                    <dd className="text-right">{number}</dd>
                    <dt className="text-muted-foreground">Received By (Technician)</dt>
                    <dd className="text-right">{note.receivedBy.name}</dd>
                    {note.oldInvoiceNumber && (
                      <>
                        <dt className="text-muted-foreground">Invoice No</dt>
                        <dd className="text-right">
                          {note.oldInvoiceId ? (
                            <DocumentLink permission="INVOICES.VIEW" to={`/invoices/${note.oldInvoiceId}`}>
                              {note.oldInvoiceNumber}
                            </DocumentLink>
                          ) : (
                            note.oldInvoiceNumber
                          )}
                        </dd>
                      </>
                    )}
                  </dl>
                </div>
                <div>
                  <p className="mb-1.5 text-xs text-muted-foreground">Customer Details</p>
                  <div className="rounded-md border border-foreground/60 px-3 py-2.5 text-xs leading-relaxed">
                    {note.customer ? (
                      <>
                        <p className="font-medium">
                          <DocumentLink permission="CUSTOMERS.VIEW" to={`/customers/${note.customer.id}`}>
                            {note.customer.code}
                          </DocumentLink>{" "}
                          {note.customer.name}
                        </p>
                        {customerAddress && <p>{customerAddress}</p>}
                        <Phones phones={note.customer.phones} />
                        <Email email={note.customer.email} />
                      </>
                    ) : (
                      <>
                        <p className="font-medium">{note.customerName}</p>
                        {note.customerAddress && <p>{note.customerAddress}</p>}
                        <Phones phones={note.customerPhone ? [note.customerPhone] : []} />
                        <Email email={note.customerEmail} />
                      </>
                    )}
                  </div>
                </div>
                {/* Someone other than the customer brought it in: who, in case the claim is questioned. */}
                {note.requesterName && (
                  <div>
                    <p className="mb-1.5 text-xs text-muted-foreground">Brought In By</p>
                    <div className="rounded-md border border-foreground/60 px-3 py-2.5 text-xs leading-relaxed">
                      <p className="font-medium">{note.requesterName}</p>
                      {note.requesterAddress && <p>{note.requesterAddress}</p>}
                      <Phones phones={note.requesterPhone ? [note.requesterPhone] : []} />
                      {note.requesterNote && <p className="whitespace-pre-line">{note.requesterNote}</p>}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* The printed note's items, with each unit's warranty besides. Only this table scrolls sideways on a phone. */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[48rem] border-y text-xs">
                <thead className="border-b font-semibold">
                  <tr className="[&>th]:px-2 [&>th]:py-3 [&>th]:text-left">
                    <th className="w-10 text-center!">#</th>
                    <th>SKU</th>
                    <th>Model</th>
                    <th>Category</th>
                    <th>Serial No.</th>
                    <th>Warranty</th>
                    <th>Accessories</th>
                  </tr>
                </thead>
                <tbody>
                  {note.items.map((item) => {
                    const warrantyEnd = item.serialItem?.warrantyEndsAt ?? null
                    return (
                      <tr key={item.id} className="border-b align-top last:border-b-0 [&>td]:px-2 [&>td]:py-3">
                        <td className="text-center">{item.lineNo}</td>
                        <td>{item.product?.sku ?? "N/A"}</td>
                        <td className="whitespace-normal">{item.model}</td>
                        <td>{item.category ?? "N/A"}</td>
                        <td>
                          {item.serialItemId ? (
                            <DocumentLink permission="SERIAL_ITEMS.VIEW" to={`/serial-items/${item.serialItemId}`}>
                              {item.serialNumber}
                            </DocumentLink>
                          ) : (
                            <span className="font-mono">{item.serialNumber ?? "N/A"}</span>
                          )}
                        </td>
                        <td>
                          {warrantyEnd === null ? (
                            <span className="text-muted-foreground">{item.serialItem ? "No warranty" : "Unknown"}</span>
                          ) : warrantyEnd >= today ? (
                            <StatusPill tone="good" dot>
                              Until {format.date(warrantyEnd)}
                            </StatusPill>
                          ) : (
                            <StatusPill tone="bad" dot>
                              Ended {format.date(warrantyEnd)}
                            </StatusPill>
                          )}
                        </td>
                        <td className="whitespace-pre-line">{item.accessoriesReceived ?? "N/A"}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="space-y-1 text-xs">
              <p className="font-semibold">Initial Observations</p>
              {observations.length > 0 ? (
                observations.map((line, index) => <p key={index}>* {line}</p>)
              ) : (
                <p className="text-muted-foreground">None recorded.</p>
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* What the printed note leaves out: for staff. */}
      <Card className="gap-0 p-5 text-sm shadow-card">
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          <Info label="Status">{statusLabels[status]}</Info>
          <Info label="Repair">
            {note.repair && (
              <DocumentLink permission="REPAIRS.VIEW" to={`/repairs/${note.repair.id}`} note={note.repair.status === "cancelled" ? "cancelled" : undefined}>
                {note.repair.repairNumber}
              </DocumentLink>
            )}
          </Info>
          <Info label="Items in warranty">{`${inWarranty} of ${note.items.length}`}</Info>
          <Info label="Branch">{branchName}</Info>
          <Info label="Created">{when(note.createdAt, note.creator)}</Info>
          <Info label="Modified">{note.modifiedAt && format.dateTime(note.modifiedAt)}</Info>
          {note.confirmedAt && <Info label="Repair confirmed">{when(note.confirmedAt, note.confirmer)}</Info>}
          {note.cancelledAt && <Info label="Cancelled">{when(note.cancelledAt, note.canceller)}</Info>}
          {status === "cancelled" && <Info label="Reason the job was cancelled">{note.cancelReason}</Info>}
        </dl>
      </Card>

      <JobHistoryCard events={note.events} />
    </div>
  )
}

// The repair job's history (plan D20), newest first: each step, who and when, and why for reopening and cancelling.
// Shown on the note's page and its repair's page.
export function JobHistoryCard({ events }: { events: RepairJobEvent[] }) {
  const format = useFormat()
  return (
    <DetailCard title="History" icon={HistoryIcon} tone="amber" single>
      {events.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>
      ) : (
        <ol className="space-y-3">
          {events.toReversed().map((event) => (
            <li key={event.id} className="text-sm">
              <p className="font-medium">{jobActionLabels[event.action]}</p>
              <p className="text-xs text-muted-foreground">
                {format.dateTime(event.createdAt)}
                {event.creator && ` by ${event.creator.name}`}
              </p>
              {event.reason && <p className="mt-0.5 whitespace-pre-line">{event.reason}</p>}
            </li>
          ))}
        </ol>
      )}
    </DetailCard>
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

function Phones({ phones }: { phones: string[] }) {
  if (phones.length === 0) return null
  return (
    <p>
      {phones.map((phone, index) => (
        <span key={phone}>
          {index > 0 && ", "}
          <a href={`tel:${phone}`} className="text-primary hover:underline">
            {phone}
          </a>
        </span>
      ))}
    </p>
  )
}

function Email({ email }: { email: string | null }) {
  if (!email) return null
  return (
    <p>
      <a href={`mailto:${email}`} className="text-primary hover:underline">
        {email}
      </a>
    </p>
  )
}

// Same colours as the status pill.
function statusBand(status: RepairReceivedNote["status"]) {
  if (status === "cancelled") return "bg-destructive"
  if (status === "received") return "bg-status-open"
  return "bg-status-confirmed"
}

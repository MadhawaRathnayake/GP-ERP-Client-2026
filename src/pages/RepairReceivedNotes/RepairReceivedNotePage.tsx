import { BanIcon, CalendarIcon, ClipboardListIcon, FingerprintIcon, HammerIcon, HistoryIcon, PackageIcon, PencilIcon, RotateCcwIcon, ShieldCheckIcon, UserIcon, UserRoundCheckIcon, WrenchIcon } from "lucide-react"
import { useParams } from "react-router-dom"

import { useCan } from "@/app/auth"
import { useFormat, useSettings } from "@/app/settings"
import { DetailCard, DetailSkeleton, Field, StatTile } from "@/components/DetailCard"
import { DocumentLink } from "@/components/DocumentLink"
import { LifecycleBar } from "@/components/LifecycleBar"
import { QueryError } from "@/components/StatusView"
import { StatusPill, type PillTone } from "@/components/StatusPill"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, PdfButtons, TopBarButton } from "@/components/TopBarButton"
import { Card } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useBranchName } from "@/pages/Admin/api"
import { ReasonButton } from "@/pages/InternalRequisitions/InternalRequisitionPage"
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

      {/* Profile: the number and customer, then the figures checked first. */}
      <Card className="gap-0 py-0 shadow-card">
        <div className="bg-linear-to-br from-primary/15 via-chart-2/8 to-chart-5/10 p-5 sm:p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-16 max-w-56 min-w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-chart-1/15 px-4 text-chart-1">
              <span className="text-[0.65rem] font-medium tracking-widest uppercase opacity-80">RRN</span>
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
          <StatTile icon={PackageIcon} tone="blue" label="Items" value={note.items.length} />
          <StatTile icon={CalendarIcon} tone="amber" label="Received" value={format.date(note.receivedAt)} />
          <StatTile icon={UserIcon} tone="violet" label="Received by" value={note.receivedBy.name} />
          <StatTile icon={ShieldCheckIcon} tone="teal" label="In warranty" value={`${inWarranty} of ${note.items.length}`} />
        </div>
      </Card>

      <Card className="p-5 shadow-card sm:p-6">
        <LifecycleBar steps={jobLifecycle({ ...note, receivedBy: note.receivedBy.name })} label={statusLabels[status]} />
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <ItemsCard note={note} today={today} />
          <DetailCard title="Initial observations" icon={ClipboardListIcon} tone="amber" single>
            <Field label="Observed when received">
              {note.initialObservations && <span className="whitespace-pre-line">{note.initialObservations}</span>}
            </Field>
            {status === "cancelled" && <Field label="Reason the job was cancelled">{note.cancelReason}</Field>}
          </DetailCard>
        </div>

        <div className="space-y-5">
          <DetailCard title="Customer" icon={UserIcon} tone="teal" single>
            {note.customer ? (
              <>
                <Field label="Customer">
                  <DocumentLink permission="CUSTOMERS.VIEW" to={`/customers/${note.customer.id}`}>
                    {note.customer.code}
                  </DocumentLink>{" "}
                  {note.customer.name}
                </Field>
                <Field label="Phone">
                  {note.customer.phones.length > 0 &&
                    note.customer.phones.map((phone, index) => (
                      <span key={phone}>
                        {index > 0 && ", "}
                        <a href={`tel:${phone}`} className="text-primary hover:underline">
                          {phone}
                        </a>
                      </span>
                    ))}
                </Field>
              </>
            ) : (
              <>
                <Field label="Name">{note.customerName}</Field>
                <Field label="Phone">
                  {note.customerPhone && (
                    <a href={`tel:${note.customerPhone}`} className="text-primary hover:underline">
                      {note.customerPhone}
                    </a>
                  )}
                </Field>
                <Field label="Email">
                  {note.customerEmail && (
                    <a href={`mailto:${note.customerEmail}`} className="text-primary hover:underline">
                      {note.customerEmail}
                    </a>
                  )}
                </Field>
                <Field label="Address">{note.customerAddress}</Field>
              </>
            )}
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
          </DetailCard>
          {/* Someone other than the customer brought it in: who, in case the claim is questioned. */}
          {note.requesterName && (
            <DetailCard title="Brought in by" icon={UserRoundCheckIcon} tone="rose" single>
              <Field label="Name">{note.requesterName}</Field>
              <Field label="Phone">
                {note.requesterPhone && (
                  <a href={`tel:${note.requesterPhone}`} className="text-primary hover:underline">
                    {note.requesterPhone}
                  </a>
                )}
              </Field>
              <Field label="Address">{note.requesterAddress}</Field>
              <Field label="Note">{note.requesterNote && <span className="whitespace-pre-line">{note.requesterNote}</span>}</Field>
            </DetailCard>
          )}
          <DetailCard title="Record" icon={FingerprintIcon} tone="violet" single>
            <Field label="RRN number">
              <span className="font-mono">{number}</span>
            </Field>
            <Field label="Repair">
              {note.repair && (
                <DocumentLink permission="REPAIRS.VIEW" to={`/repairs/${note.repair.id}`} note={note.repair.status === "cancelled" ? "cancelled" : undefined}>
                  {note.repair.repairNumber}
                </DocumentLink>
              )}
            </Field>
            <Field label="Branch">{branchName}</Field>
            <Field label="Received">{format.dateTime(note.receivedAt)}</Field>
            <Field label="Created">
              {format.dateTime(note.createdAt)}
              {note.creator && ` by ${note.creator.name}`}
            </Field>
            {note.confirmedAt && (
              <Field label="Repair confirmed">
                {format.dateTime(note.confirmedAt)}
                {note.confirmer && ` by ${note.confirmer.name}`}
              </Field>
            )}
            {note.cancelledAt && (
              <Field label="Cancelled">
                {format.dateTime(note.cancelledAt)}
                {note.canceller && ` by ${note.canceller.name}`}
              </Field>
            )}
          </DetailCard>
          <JobHistoryCard events={note.events} />
        </div>
      </div>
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

// Each item with its serial (a link to the unit when the system knows it), its warranty, and what came with it.
function ItemsCard({ note, today }: { note: RepairReceivedNote; today: string }) {
  const format = useFormat()
  return (
    <Card className="gap-0 py-0 shadow-card">
      <div className="flex items-center gap-3 border-b bg-linear-to-r from-chart-1/10 to-transparent px-5 py-3">
        <span className="flex size-8 items-center justify-center rounded-lg bg-chart-1/15 text-chart-1">
          <PackageIcon className="size-4" />
        </span>
        <h2 className="font-medium">Items received</h2>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10 pl-5">#</TableHead>
            <TableHead>Item</TableHead>
            <TableHead>Serial number</TableHead>
            <TableHead>Warranty</TableHead>
            <TableHead className="pr-5">Accessories received</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {note.items.map((item) => {
            const warrantyEnd = item.serialItem?.warrantyEndsAt ?? null
            return (
              <TableRow key={item.id}>
                <TableCell className="pl-5 align-top">{item.lineNo}</TableCell>
                <TableCell className="max-w-72 align-top whitespace-normal">
                  {item.product && <span className="block font-medium">{item.product.sku}</span>}
                  <span className="block text-sm">{item.model}</span>
                  {item.category && <span className="block text-xs text-muted-foreground">{item.category}</span>}
                </TableCell>
                <TableCell className="align-top">
                  {item.serialItemId ? (
                    <DocumentLink permission="SERIAL_ITEMS.VIEW" to={`/serial-items/${item.serialItemId}`}>
                      {item.serialNumber}
                    </DocumentLink>
                  ) : (
                    <span className="font-mono">{item.serialNumber ?? "—"}</span>
                  )}
                </TableCell>
                <TableCell className="align-top">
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
                </TableCell>
                <TableCell className="max-w-56 pr-5 align-top whitespace-normal">{item.accessoriesReceived ?? "—"}</TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </Card>
  )
}

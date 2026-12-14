import {
  BadgeCheckIcon,
  BanIcon,
  BanknoteIcon,
  CalendarIcon,
  CheckIcon,
  ClipboardListIcon,
  FingerprintIcon,
  PencilIcon,
  ReceiptIcon,
  Undo2Icon,
  UserIcon,
  WalletIcon,
  type LucideIcon,
} from "lucide-react"
import { useParams } from "react-router-dom"

import { useCan } from "@/app/auth"
import { useFormat, useSettings } from "@/app/settings"
import { DetailCard, DetailSkeleton, Field, StatTile } from "@/components/DetailCard"
import { DocumentLink } from "@/components/DocumentLink"
import { QueryError } from "@/components/StatusView"
import { StatusPill, type PillTone } from "@/components/StatusPill"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, PdfButtons, TopBarButton } from "@/components/TopBarButton"
import { Card } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useBranchName } from "@/pages/Admin/api"
import { useAddressCountry } from "@/app/countries"
import { ReasonButton } from "@/pages/InternalRequisitions/InternalRequisitionPage"
import { invoiceNumberOf, isCancelled, paymentMethodLabels, statusLabels, type InvoiceStatus } from "@/pages/MoneyDocuments/Invoices/types"
import { ConfirmButton } from "@/pages/MoneyDocuments/Quotations/QuotationPage"

import {
  useCancelRepairInvoice,
  useConfirmRepairInvoiceCredit,
  useConfirmRepairInvoicePayment,
  useFinalizeRepairInvoice,
  useRepairInvoice,
  useUndoRepairInvoiceConfirmation,
} from "./api"
import type { RepairInvoice } from "./types"

const statusTones: Record<InvoiceStatus, PillTone> = {
  draft: "info",
  paymentConfirmed: "good",
  creditConfirmed: "good",
  finalized: "good",
  cancelled: "bad",
  cancelledAfterFinalized: "bad",
}

export function RepairInvoicePage() {
  const { id = "" } = useParams()
  const can = useCan()
  const format = useFormat()
  const { data: settings } = useSettings()
  const addressCountry = useAddressCountry()
  const { data: invoice, isPending, isError, error } = useRepairInvoice(id)
  const branchName = useBranchName(invoice?.branchId)
  const confirmPayment = useConfirmRepairInvoicePayment()
  const confirmCredit = useConfirmRepairInvoiceCredit()
  const undoConfirmation = useUndoRepairInvoiceConfirmation()
  const finalize = useFinalizeRepairInvoice()
  const cancel = useCancelRepairInvoice()

  if (isPending || isError) {
    return (
      <div className="mx-auto max-w-6xl">
        <TopBarActions>
          <BackButton to="/repair-invoices" label="Repair invoices" />
        </TopBarActions>
        {isPending ? <DetailSkeleton label="Loading repair invoice" /> : <QueryError error={error} />}
      </div>
    )
  }

  const { status, repair, customer } = invoice
  const note = repair.repairReceivedNote
  const number = invoiceNumberOf(invoice)
  const isDraft = status === "draft"
  const isConfirmed = status === "paymentConfirmed" || status === "creditConfirmed"
  const isCredit = invoice.paymentMethod === "credit"
  // The printed date: the day it was finalized (a draft: the day it was made), in the company's timezone.
  const invoiceDate = new Intl.DateTimeFormat("en-US", { timeZone: settings?.timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(invoice.finalizedAt ?? invoice.createdAt),
  )

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <TopBarActions>
        <BackButton to="/repair-invoices" label="Repair invoices" />
        {isDraft && can("REPAIR_INVOICES.EDIT") && <TopBarButton to={`/repair-invoices/${invoice.id}/edit`} icon={PencilIcon} label="Edit" />}
        {isDraft && can("REPAIR_INVOICES.CONFIRM_PAYMENT") && (
          <ConfirmAction
            icon={CheckIcon}
            label="Confirm payment"
            // The server refuses it too.
            blocker={isCredit ? "Its payment method is Credit: confirm credit instead." : null}
            title={`Confirm payment for ${number}?`}
            description="Records that the customer has paid. It can't be edited after this unless the confirmation is undone."
            pending={confirmPayment.isPending}
            onConfirm={(close) => confirmPayment.mutate(invoice.id, { onSuccess: close })}
          />
        )}
        {isDraft && can("REPAIR_INVOICES.CONFIRM_CREDIT") && (
          <ConfirmAction
            icon={BadgeCheckIcon}
            label="Confirm credit"
            blocker={isCredit ? null : "Its payment method isn't Credit: change it to Credit (Edit) to confirm credit."}
            title={`Confirm credit for ${number}?`}
            description="Allows this repair to be invoiced on credit. It can't be edited after this unless the confirmation is undone."
            pending={confirmCredit.isPending}
            onConfirm={(close) => confirmCredit.mutate(invoice.id, { onSuccess: close })}
          />
        )}
        {isConfirmed && can("REPAIR_INVOICES.UNDO_CONFIRMATION") && (
          <ConfirmButton
            icon={Undo2Icon}
            label="Undo confirmation"
            title={`Undo the ${status === "paymentConfirmed" ? "payment" : "credit"} confirmation?`}
            description={`${number} goes back to draft and can be edited again.`}
            pending={undoConfirmation.isPending}
            onConfirm={(close) => undoConfirmation.mutate(invoice.id, { onSuccess: close })}
          />
        )}
        {!isCancelled(status) && can("REPAIR_INVOICES.CANCEL") && (
          <ReasonButton
            icon={BanIcon}
            label="Cancel"
            title={`Cancel ${number}?`}
            description={
              status !== "finalized"
                ? "The invoice is cancelled and the repair can be invoiced again."
                : `The invoice is cancelled and repair ${repair.repairNumber} goes back to completed, to be invoiced again. The spare parts stay used.`
            }
            destructive
            pending={cancel.isPending}
            onConfirm={(reason, close) => cancel.mutate({ id: invoice.id, reason }, { onSuccess: close })}
          />
        )}
        {isConfirmed && can("REPAIR_INVOICES.FINALIZE") && (
          <ConfirmButton
            icon={CheckIcon}
            label="Finalize"
            primary
            title={`Finalize ${number}?`}
            description="It gets its invoice number, the spare parts' warranty starts, and the item is issued back to the customer. It can't be edited afterwards, only cancelled."
            pending={finalize.isPending}
            onConfirm={(close) => finalize.mutate(invoice.id, { onSuccess: close })}
          />
        )}
        {/* A cancelled invoice has no document to send. */}
        {!isCancelled(status) && (
          <PdfButtons
            fileName={`${number} ${customer.name}.pdf`}
            document={() =>
              import("./RepairInvoiceDocument").then((module) => (
                <module.RepairInvoiceDocument invoice={invoice} invoiceDate={invoiceDate} countryName={addressCountry(customer.country)} />
              ))
            }
          />
        )}
      </TopBarActions>

      {/* Profile: the number and customer, then the figures checked first. */}
      <Card className="gap-0 py-0 shadow-card">
        <div className="bg-linear-to-br from-primary/15 via-chart-2/8 to-chart-5/10 p-5 sm:p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-16 max-w-64 min-w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-chart-1/15 px-4 text-chart-1">
              <span className="text-[0.65rem] font-medium tracking-widest uppercase opacity-80">{isDraft ? "Draft invoice" : "Repair invoice"}</span>
              <span className="max-w-full truncate font-mono text-lg font-semibold">{number}</span>
            </div>
            <div className="min-w-0 space-y-2">
              <h1 className="truncate text-2xl font-semibold tracking-tight">{customer.name}</h1>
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
          <StatTile icon={CalendarIcon} tone="amber" label={isDraft ? "Created" : "Invoice date"} value={format.date(invoice.finalizedAt ?? invoice.createdAt)} />
          <StatTile icon={CalendarIcon} tone="violet" label="Due date" value={format.date(invoice.dueDate)} />
          <StatTile icon={WalletIcon} tone="blue" label="Payment" value={invoice.paymentMethod ? paymentMethodLabels[invoice.paymentMethod] : "—"} />
          <StatTile icon={BanknoteIcon} tone="teal" label="Total" value={format.money(invoice.grandTotal)} />
        </div>
      </Card>

      {isDraft && (
        <p className="text-sm text-muted-foreground">
          A draft: its PDF is the customer&apos;s price. Confirm the payment once paid, or the credit, then finalize it; the item then goes
          back to the customer.
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <ChargesCard invoice={invoice} />
        </div>

        <div className="space-y-5">
          <DetailCard title="Repair" icon={ClipboardListIcon} tone="teal" single>
            <Field label="Repair">
              <DocumentLink permission="REPAIRS.VIEW" to={`/repairs/${repair.id}`}>
                {repair.repairNumber}
              </DocumentLink>
            </Field>
            <Field label="Repair received note">
              <DocumentLink permission="REPAIR_RECEIVED_NOTES.VIEW" to={`/repair-received-notes/${note.id}`}>
                {note.repairReceivedNoteNumber}
              </DocumentLink>
            </Field>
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
            <Field label="Technician">{repair.technician.name}</Field>
            <Field label="Types of repair">{repair.repairTypes.join(", ")}</Field>
            {note.requesterName && <Field label="Brought in by">{note.requesterName}</Field>}
          </DetailCard>
          <DetailCard title="Customer" icon={UserIcon} tone="blue" single>
            <Field label="Customer">
              <DocumentLink permission="CUSTOMERS.VIEW" to={`/customers/${customer.id}`}>
                {customer.code}
              </DocumentLink>{" "}
              {customer.name}
            </Field>
            <Field label="Phone">
              {customer.phones.length > 0 && (
                <span className="flex flex-col">
                  {customer.phones.map((phone) => (
                    <a key={phone} href={`tel:${phone}`} className="text-primary hover:underline">
                      {phone}
                    </a>
                  ))}
                </span>
              )}
            </Field>
            {note.isNonGp && note.customerName !== customer.name && <Field label="Name on the repair received note">{note.customerName}</Field>}
            <Field label="Payment details">{invoice.paymentDetails}</Field>
            <Field label="Notes">{invoice.notes && <span className="whitespace-pre-line">{invoice.notes}</span>}</Field>
          </DetailCard>
          <DetailCard title="Record" icon={FingerprintIcon} tone="violet" single>
            <Field label="Draft number">
              <span className="font-mono">{invoice.draftNumber}</span>
            </Field>
            <Field label="Branch">{branchName}</Field>
            <Field label="Created">
              {format.dateTime(invoice.createdAt)}
              {invoice.creator && ` by ${invoice.creator.name}`}
            </Field>
            {invoice.confirmedAt && (
              <Field label={isCredit ? "Credit confirmed" : "Payment confirmed"}>
                {format.dateTime(invoice.confirmedAt)}
                {invoice.confirmer && ` by ${invoice.confirmer.name}`}
              </Field>
            )}
            {invoice.finalizedAt && (
              <Field label="Finalized">
                {format.dateTime(invoice.finalizedAt)}
                {invoice.finalizer && ` by ${invoice.finalizer.name}`}
              </Field>
            )}
            {invoice.cancelledAt && (
              <Field label="Cancelled">
                {format.dateTime(invoice.cancelledAt)}
                {invoice.canceller && ` by ${invoice.canceller.name}`}
              </Field>
            )}
          </DetailCard>
        </div>
      </div>
    </div>
  )
}

// A confirmation the payment method doesn't allow is shown disabled, saying why, instead of failing on the server. Also
// used by the warranty invoice page.
export function ConfirmAction({
  icon,
  label,
  blocker,
  title,
  description,
  pending,
  onConfirm,
}: {
  icon: LucideIcon
  label: string
  blocker: string | null
  title: string
  description: string
  pending: boolean
  onConfirm: (close: () => void) => void
}) {
  if (blocker) return <TopBarButton icon={icon} label={label} disabled title={blocker} />
  return <ConfirmButton icon={icon} label={label} primary title={title} description={description} pending={pending} onConfirm={onConfirm} />
}

// The spare parts (each with its units' serials and, once finalized, its warranty end) and the service charge, with the
// server's totals.
function ChargesCard({ invoice }: { invoice: RepairInvoice }) {
  const format = useFormat()
  const vatRate = invoice.serviceTaxRate ?? invoice.items[0]?.taxRate ?? 0
  return (
    <Card className="gap-0 py-0 shadow-card">
      <div className="flex items-center gap-3 border-b bg-linear-to-r from-chart-3/10 to-transparent px-5 py-3">
        <span className="flex size-8 items-center justify-center rounded-lg bg-chart-3/18 text-chart-3">
          <ReceiptIcon className="size-4" />
        </span>
        <h2 className="font-medium">Charges</h2>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">Item</TableHead>
            <TableHead className="text-right">Quantity</TableHead>
            <TableHead className="text-right">Unit price</TableHead>
            <TableHead className="text-right">VAT</TableHead>
            <TableHead className="pr-5 text-right">Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {invoice.items.map((item) => {
            const serials = invoice.repair.units.filter((unit) => unit.productId === item.productId)
            return (
              <TableRow key={item.id}>
                <TableCell className="max-w-72 pl-5 align-top whitespace-normal">
                  <DocumentLink permission="PRODUCTS.VIEW" to={`/products/${item.productId}`}>
                    {item.product.sku}
                  </DocumentLink>
                  <span className="block text-sm">{item.description}</span>
                  {serials.length > 0 && (
                    <span className="block font-mono text-xs text-muted-foreground">{serials.map((unit) => unit.serialNumber).join(", ")}</span>
                  )}
                  {item.warrantyEndsAt && <span className="block text-xs text-muted-foreground">Warranty until {format.date(item.warrantyEndsAt)}</span>}
                </TableCell>
                <TableCell className="text-right align-top tabular-nums">{item.quantity}</TableCell>
                <TableCell className="text-right align-top tabular-nums">{format.money(item.unitPrice)}</TableCell>
                <TableCell className="text-right align-top tabular-nums">{format.money(item.taxAmount)}</TableCell>
                <TableCell className="pr-5 text-right align-top tabular-nums">{format.money(item.lineTotal)}</TableCell>
              </TableRow>
            )
          })}
          <TableRow>
            <TableCell className="pl-5 font-medium">Service charge</TableCell>
            <TableCell />
            <TableCell className="text-right tabular-nums">{format.money(invoice.serviceCharge ?? 0)}</TableCell>
            <TableCell />
            <TableCell className="pr-5" />
          </TableRow>
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell colSpan={4} className="pl-5 text-right text-muted-foreground">
              Subtotal
            </TableCell>
            <TableCell className="pr-5 text-right tabular-nums">{format.money(invoice.subtotal)}</TableCell>
          </TableRow>
          <TableRow>
            <TableCell colSpan={4} className="pl-5 text-right text-muted-foreground">
              VAT ({vatRate}%)
            </TableCell>
            <TableCell className="pr-5 text-right tabular-nums">{format.money(invoice.taxTotal)}</TableCell>
          </TableRow>
          <TableRow>
            <TableCell colSpan={4} className="pl-5 text-right font-semibold">
              Total
            </TableCell>
            <TableCell className="pr-5 text-right font-semibold tabular-nums">{format.money(invoice.grandTotal)}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </Card>
  )
}

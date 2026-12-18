import {
  BadgeCheckIcon,
  BanIcon,
  CheckIcon,
  PencilIcon,
  Undo2Icon,
  type LucideIcon,
} from "lucide-react"
import { type ReactNode } from "react"
import { useParams } from "react-router-dom"

import { useCan } from "@/app/auth"
import { useFormat, useSettings } from "@/app/settings"
import { DetailSkeleton } from "@/components/DetailCard"
import { DocumentLink } from "@/components/DocumentLink"
import { QueryError } from "@/components/StatusView"
import { StatusPill, type PillTone } from "@/components/StatusPill"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, PdfButtons, TopBarButton } from "@/components/TopBarButton"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { warrantyLabel } from "@/pages/Products/types"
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
import { amountInWords, ssclNote, supplier } from "./types"

const backCardClass = "absolute inset-x-0 top-0 h-14 overflow-hidden rounded-2xl shadow-md shadow-primary/20"

const backCardFadeClass = "h-full bg-linear-to-r from-transparent via-card/35 to-card/70"

const glassCardClass =
  "relative gap-0 overflow-hidden border-white/60 bg-card/75 py-0 shadow-2xl shadow-primary/15 inset-shadow-sm inset-shadow-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-card/70 dark:shadow-black/40 dark:inset-shadow-white/10"

const glassEdgeClass =
  "pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent"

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
  const customerAddress = [customer.houseNumber, customer.street, customer.city, customer.district, addressCountry(customer.country)]
    .filter(Boolean)
    .join(", ")
  const modeOfPayment = invoice.paymentMethod
    ? `${paymentMethodLabels[invoice.paymentMethod]}${invoice.paymentDetails ? ` (${invoice.paymentDetails})` : ""}`
    : ""
  // The parts and the service charge take the VAT rate from the settings when it's saved, so they share one.
  const vatRate = invoice.serviceTaxRate ?? invoice.items[0]?.taxRate ?? 0
  // As the printed invoice words them; the server's figures as they are.
  const totals: [string, number, boolean][] = [
    ["Total Value of Supply", invoice.subtotal, false],
    [`VAT Amount (Total Value of Supply @ ${vatRate}%)`, invoice.taxTotal, false],
    ["Total Amount including VAT", invoice.grandTotal, true],
  ]
  // Who did it and when, e.g. "9 Nov 2026, 10:15 by Nimal".
  const when = (at: string, by: { name: string } | null) => `${format.dateTime(at)}${by ? ` by ${by.name}` : ""}`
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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          {isDraft ? "Draft repair invoice" : "Repair invoice"} {number}
        </h1>
        <div className="flex flex-wrap gap-2">
          {note.isNonGp && <StatusPill>Bought elsewhere (non-GP)</StatusPill>}
          <StatusPill tone={statusTones[status]} dot>
            {statusLabels[status]}
          </StatusPill>
        </div>
      </div>

      {isDraft && (
        <p className="text-sm text-muted-foreground">
          A draft: its PDF is the customer&apos;s price. Confirm the payment once paid, or the credit, then finalize it; the item then goes
          back to the customer.
        </p>
      )}

      {/* Laid out like the printed tax invoice. */}
      <div className="relative pt-3">
        <div aria-hidden className={cn(backCardClass, statusBand[status])}>
          <div className={backCardFadeClass} />
        </div>

        <Card className={glassCardClass}>
          <div className={glassEdgeClass} />
          <div className="flex flex-col gap-5 p-5 text-sm sm:p-8">
            <img src="/invoice-logo.png" alt="Gunda Power" className="w-56 sm:w-72" />
            <h2 className="text-center text-base font-semibold tracking-widest">{isDraft ? "DRAFT INVOICE" : "TAX INVOICE"}</h2>

            <div className="grid gap-3 sm:grid-cols-2">
              <Box>
                Date of Invoice: <strong className="font-medium">{format.date(invoice.finalizedAt ?? invoice.createdAt)}</strong>
              </Box>
              <Box>
                Tax Invoice No.: <strong className="font-medium">{number}</strong>
              </Box>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Box>
                <p>Supplier’s TIN: {supplier.tin}</p>
                <p className="font-medium">{supplier.name}</p>
                <p>{supplier.address}</p>
                <p>{supplier.tel}</p>
                <p>{supplier.email}</p>
              </Box>
              <Box>
                <p>Purchaser’s TIN: {customer.tinNumber || customer.vatNumber?.split("-")[0] || "N/A"}</p>
                <p>Purchaser’s VAT: {customer.vatNumber || "N/A"}</p>
                <p className="font-medium">
                  <DocumentLink permission="CUSTOMERS.VIEW" to={`/customers/${customer.id}`}>
                    {customer.name}
                  </DocumentLink>
                </p>
                {customerAddress && <p>{customerAddress}</p>}
                {customer.phones.length > 0 && (
                  <p>
                    {customer.phones.map((phone, index) => (
                      <span key={phone}>
                        {index > 0 && " / "}
                        <a href={`tel:${phone}`} className="text-primary hover:underline">
                          {phone}
                        </a>
                      </span>
                    ))}
                  </p>
                )}
                {customer.email && (
                  <a href={`mailto:${customer.email}`} className="block text-primary hover:underline">
                    {customer.email}
                  </a>
                )}
              </Box>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Box>
                Date of Delivery: <strong className="font-medium">{format.date(invoice.dueDate)}</strong>
              </Box>
              <Box>
                Place of Supply: <strong className="font-medium">{supplier.placeOfSupply}</strong>
              </Box>
            </div>

            <Box>
              <p>Additional Information:</p>
              <p>* Customer Code: {customer.code}</p>
              <p>* Invoice Type: Repair</p>
              <p>
                * Repair Ref.:{" "}
                <DocumentLink permission="REPAIRS.VIEW" to={`/repairs/${repair.id}`}>
                  {repair.repairNumber}
                </DocumentLink>
              </p>
              <p>
                * Repair Received Note Ref.:{" "}
                <DocumentLink permission="REPAIR_RECEIVED_NOTES.VIEW" to={`/repair-received-notes/${note.id}`}>
                  {note.repairReceivedNoteNumber}
                </DocumentLink>
              </p>
              {note.requesterName && <p>* Brought in by: {note.requesterName}</p>}
              <p>{ssclNote}</p>
            </Box>

            {/* The items the customer brought in, and what was found and done. */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[32rem] border text-xs">
                <thead className="border-b bg-muted/50 font-semibold">
                  <tr className="[&>th]:border-r [&>th]:px-2 [&>th]:py-2 [&>th]:last:border-r-0">
                    <th className="w-10">#</th>
                    <th>Item Repaired</th>
                    <th>Serial Number</th>
                  </tr>
                </thead>
                <tbody>
                  {note.items.map((item, index) => (
                    <tr key={index} className="border-b last:border-b-0 [&>td]:border-r [&>td]:px-2 [&>td]:py-2 [&>td]:last:border-r-0">
                      <td className="text-center">{index + 1}</td>
                      <td>{item.model}</td>
                      <td className="font-mono">{item.serialNumber ?? "N/A"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="grid grid-cols-[minmax(8rem,14rem)_1fr] border text-xs [&>*]:border-b [&>*]:px-2 [&>*]:py-2 [&>dt]:border-r">
              <dt>Error Description</dt>
              <dd className="whitespace-pre-line">{repair.errorDescription || "N/A"}</dd>
              <dt className="border-b-0!">{repair.repairTypes.length > 1 ? "Types of Repair" : "Type of Repair"}</dt>
              <dd className="border-b-0!">{repair.repairTypes.join(", ") || "N/A"}</dd>
            </dl>

            {/* The spare parts and the service charge, with the server's totals. */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] border text-xs">
                <thead className="border-b bg-muted/50 font-semibold">
                  <tr className="[&>th]:border-r [&>th]:px-2 [&>th]:py-2 [&>th]:last:border-r-0">
                    <th className="w-20">Reference</th>
                    <th>Item Description</th>
                    <th className="w-14">Qty.</th>
                    <th className="w-32 text-right">Unit Price</th>
                    <th className="w-40 text-right">Amount Excluding VAT (Rs.)</th>
                  </tr>
                </thead>
                <tbody className="[&>tr]:border-b [&_td]:border-r [&_td]:px-2 [&_td]:py-2 [&_td]:align-top [&_td]:last:border-r-0">
                  {invoice.items.map((item, index) => {
                    const serials = repair.units.filter((unit) => unit.productId === item.productId)
                    return (
                      <tr key={item.id}>
                        <td className="text-center">{index + 1}</td>
                        <td className="leading-relaxed">
                          {item.description}
                          <span className="block">
                            <DocumentLink permission="PRODUCTS.VIEW" to={`/products/${item.productId}`}>
                              {item.product.sku}
                            </DocumentLink>
                          </span>
                          {item.warrantyMonths > 0 && (
                            <span className="block text-muted-foreground">
                              Warranty Period - {warrantyLabel(item.warrantyMonths)}
                              {item.warrantyEndsAt && ` (until ${format.date(item.warrantyEndsAt)})`}
                            </span>
                          )}
                          {serials.length > 0 && (
                            <span className="block font-mono text-muted-foreground">S/N: {serials.map((unit) => unit.serialNumber).join(", ")}</span>
                          )}
                        </td>
                        <td className="text-center tabular-nums">{item.quantity}</td>
                        <td className="text-right tabular-nums">{format.money(item.unitPrice)}</td>
                        <td className="text-right tabular-nums">{format.money(item.subtotal)}</td>
                      </tr>
                    )
                  })}
                  <tr>
                    <td className="text-center">{invoice.items.length + 1}</td>
                    <td>Service Charge</td>
                    <td className="text-center">1</td>
                    <td className="text-right tabular-nums">{format.money(invoice.serviceCharge ?? 0)}</td>
                    <td className="text-right tabular-nums">{format.money(invoice.serviceCharge ?? 0)}</td>
                  </tr>
                  {totals.map(([label, value, bold]) => (
                    <tr key={label} className={cn("last:border-b-0", bold && "font-semibold")}>
                      <td colSpan={4}>{label}</td>
                      <td className="text-right tabular-nums">{format.money(value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Box>
              <p>
                Total Amount in words: <strong className="font-semibold">{amountInWords(invoice.grandTotal)}</strong>
              </p>
              <p>
                Mode of Payment: <strong className="font-semibold">{modeOfPayment || "-"}</strong>
              </p>
            </Box>
          </div>
        </Card>
      </div>

      {/* What the printed invoice leaves out: for staff. */}
      <Card className="gap-0 p-5 text-sm shadow-card">
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          <Info label="Status">{statusLabels[status]}</Info>
          <Info label="Draft number">{invoice.draftNumber}</Info>
          <Info label="Payment details">{invoice.paymentDetails}</Info>
          <Info label="Due date">{format.date(invoice.dueDate)}</Info>
          <Info label="Repair">
            <DocumentLink permission="REPAIRS.VIEW" to={`/repairs/${repair.id}`}>
              {repair.repairNumber}
            </DocumentLink>
            {` · reported ${format.date(repair.reportDate)}`}
            {repair.completedAt && ` · completed ${format.dateTime(repair.completedAt)}`}
          </Info>
          <Info label="Technician">{repair.technician.name}</Info>
          <Info label="Item received">{format.dateTime(note.receivedAt)}</Info>
          {note.isNonGp && note.customerName !== customer.name && (
            <Info label="Name on the repair received note">
              {note.customerName}
              {note.customerPhone && ` · ${note.customerPhone}`}
            </Info>
          )}
          <Info label="Notes">{invoice.notes}</Info>
          <Info label="Branch">{branchName}</Info>
          <Info label="Created">{when(invoice.createdAt, invoice.creator)}</Info>
          <Info label="Modified">{invoice.modifiedAt && format.dateTime(invoice.modifiedAt)}</Info>
          {invoice.confirmedAt && (
            <Info label={isCredit ? "Credit confirmed" : "Payment confirmed"}>{when(invoice.confirmedAt, invoice.confirmer)}</Info>
          )}
          {invoice.finalizedAt && <Info label="Finalized">{when(invoice.finalizedAt, invoice.finalizer)}</Info>}
          {invoice.cancelledAt && <Info label="Cancelled">{when(invoice.cancelledAt, invoice.canceller)}</Info>}
        </dl>
      </Card>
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

// One bordered box of the sheet, as the printed invoice draws them.
function Box({ children }: { children: ReactNode }) {
  return <div className="space-y-0.5 rounded-md border border-foreground/60 px-3 py-2.5 text-xs leading-relaxed">{children}</div>
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words whitespace-pre-line">{children || "-"}</dd>
    </div>
  )
}

// Same colours as the sales invoice page.
const statusBand: Record<InvoiceStatus, string> = {
  draft: "bg-status-open",
  paymentConfirmed: "bg-status-confirmed",
  creditConfirmed: "bg-status-confirmed",
  finalized: "bg-status-done",
  cancelled: "bg-destructive",
  cancelledAfterFinalized: "bg-destructive",
}

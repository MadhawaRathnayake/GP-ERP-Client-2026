import {
  BadgeCheckIcon,
  BanIcon,
  CheckIcon,
  PencilIcon,
  ScanBarcodeIcon,
  Undo2Icon,
} from "lucide-react"
import { type ReactNode } from "react"
import { useParams } from "react-router-dom"
import { company } from "@/app/company"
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
import { useBranchName } from "@/pages/Admin/api"
import { useAddressCountry } from "@/app/countries"
import { ReasonButton } from "@/components/ReasonButton"
import { invoiceNumberOf, isCancelled, paymentMethodLabels, serialProgress, serialsStillNeeded, statusLabels, type InvoiceStatus } from "@/pages/MoneyDocuments/Invoices/types"
import { ConfirmButton } from "@/components/ConfirmButton"
import { ConfirmAction } from "@/pages/MoneyDocuments/RepairInvoices/ConfirmAction"
import { amountInWords, ssclNote, supplier } from "@/pages/MoneyDocuments/RepairInvoices/types"
import {
  useCancelWarrantyInvoice,
  useConfirmWarrantyInvoiceCredit,
  useConfirmWarrantyInvoicePayment,
  useFinalizeWarrantyInvoice,
  useUndoWarrantyInvoiceConfirmation,
  useWarrantyInvoice,
} from "./api"
import { lineWarrantyWords } from "./types"

const backCardClass = "absolute inset-x-0 top-0 h-14 overflow-hidden rounded-2xl shadow-md shadow-primary/20"
const backCardFadeClass = "h-full bg-linear-to-r from-transparent via-card/35 to-card/70"
const glassCardClass =
  "relative gap-0 overflow-hidden border-white/60 bg-card/75 py-0 shadow-2xl shadow-primary/15 inset-shadow-sm inset-shadow-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-card/70 dark:shadow-black/40 dark:inset-shadow-white/10"
const glassEdgeClass =
  "pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent"

const statusTones: Record<InvoiceStatus, PillTone> = {
  draft: "info",
  prepared: "info",
  paymentConfirmed: "good",
  creditConfirmed: "good",
  finalized: "good",
  cancelled: "bad",
  cancelledAfterPrepared: "bad",
  cancelledAfterFinalized: "bad",
}

// Same colours as the sales invoice page.
const statusBand: Record<InvoiceStatus, string> = {
  draft: "bg-status-open",
  prepared: "bg-status-open",
  paymentConfirmed: "bg-status-confirmed",
  creditConfirmed: "bg-status-confirmed",
  finalized: "bg-status-done",
  cancelled: "bg-destructive",
  cancelledAfterPrepared: "bg-destructive",
  cancelledAfterFinalized: "bg-destructive",
}

export function WarrantyInvoicePage() {
  const { id = "" } = useParams()
  const can = useCan()
  const format = useFormat()
  const { data: settings } = useSettings()
  const addressCountry = useAddressCountry()
  const { data: invoice, isPending, isError, error } = useWarrantyInvoice(id)
  const branchName = useBranchName(invoice?.branchId)
  const confirmPayment = useConfirmWarrantyInvoicePayment()
  const confirmCredit = useConfirmWarrantyInvoiceCredit()
  const undoConfirmation = useUndoWarrantyInvoiceConfirmation()
  const finalize = useFinalizeWarrantyInvoice()
  const cancel = useCancelWarrantyInvoice()

  if (isPending || isError) {
    return (
      <div className="mx-auto max-w-6xl">
        <TopBarActions>
          <BackButton to="/warranty-invoices" label="Warranty invoices" />
        </TopBarActions>
        {isPending ? <DetailSkeleton label="Loading warranty invoice" /> : <QueryError error={error} />}
      </div>
    )
  }

  const { status, customer, warrantyClaim: claim } = invoice

  const number = invoiceNumberOf(invoice)

  const isDraft = status === "draft"

  const isConfirmed = status === "paymentConfirmed" || status === "creditConfirmed"

  const isFree = invoice.grandTotal === 0

  const isCredit = invoice.paymentMethod === "credit"

  // As the server (canFinalize): a 0.00 one from its draft, one with a fee once its payment or credit is confirmed.
  const canFinalize = isFree ? isDraft : isConfirmed

  const unscanned = serialsStillNeeded(serialProgress(invoice))

  const customerAddress = [customer.houseNumber, customer.street, customer.city, customer.district, addressCountry(customer.country)]
    .filter(Boolean)
    .join(", ")

  const modeOfPayment = invoice.paymentMethod
    ? `${paymentMethodLabels[invoice.paymentMethod]}${invoice.paymentDetails ? ` (${invoice.paymentDetails})` : ""}`
    : ""

  const vatRate = invoice.serviceTaxRate ?? invoice.items[0]?.taxRate ?? 0

  // As the printed invoice words them; the server's figures as they are.
  const totals: [string, number, boolean][] = [
    ["Total Value of Supply", invoice.subtotal, false],
    [`VAT Amount (Total Value of Supply @ ${vatRate}%)`, invoice.taxTotal, false],
    ["Total Amount including VAT", invoice.grandTotal, true],
  ]

  // Who did it and when, e.g. "9 Nov 2026, 10:15 by Nimal".
  const when = (at: string, by: { name: string } | null) => `${format.dateTime(at)}${by ? ` by ${by.name}` : ""}`

  // The printed date: the day it was finalized (a draft: the day it was made), in the company's timezone.
  const invoiceDate = new Intl.DateTimeFormat("en-US", { timeZone: settings?.timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(invoice.finalizedAt ?? invoice.createdAt),
  )

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <TopBarActions>
        <BackButton to="/warranty-invoices" label="Warranty invoices" />
        {isDraft && can("WARRANTY_INVOICES.EDIT") && <TopBarButton to={`/warranty-invoices/${invoice.id}/edit`} icon={PencilIcon} label="Edit" />}
        {isDraft && can("WARRANTY_INVOICES.ADD_SERIALS") && (
          <TopBarButton
            to={`/warranty-invoices/${invoice.id}/serials`}
            icon={ScanBarcodeIcon}
            label={unscanned > 0 ? `Scan replacement units (${unscanned} to go)` : "Add serial numbers"}
            tone={unscanned > 0 ? "main" : "soft"}
          />
        )}
        {/* A 0.00 invoice has nothing to pay, so nothing to confirm. */}
        {isDraft && !isFree && can("WARRANTY_INVOICES.CONFIRM_PAYMENT") && (
          <ConfirmAction
            icon={CheckIcon}
            label="Confirm payment"
            // The server refuses these too.
            blocker={!invoice.paymentMethod ? "Choose how the fee is paid first (Edit)." : isCredit ? "Its payment method is Credit: confirm credit instead." : null}
            title={`Confirm payment for ${number}?`}
            description="Records that the customer has paid the fee. It can't be edited after this unless the confirmation is undone."
            pending={confirmPayment.isPending}
            onConfirm={(close) => confirmPayment.mutate(invoice.id, { onSuccess: close })}
          />
        )}
        {isDraft && !isFree && can("WARRANTY_INVOICES.CONFIRM_CREDIT") && (
          <ConfirmAction
            icon={BadgeCheckIcon}
            label="Confirm credit"
            blocker={isCredit ? null : "Its payment method isn't Credit: change it to Credit (Edit) to confirm credit."}
            title={`Confirm credit for ${number}?`}
            description="Allows the fee to be paid on credit. It can't be edited after this unless the confirmation is undone."
            pending={confirmCredit.isPending}
            onConfirm={(close) => confirmCredit.mutate(invoice.id, { onSuccess: close })}
          />
        )}
        {isConfirmed && can("WARRANTY_INVOICES.UNDO_CONFIRMATION") && (
          <ConfirmButton
            icon={Undo2Icon}
            label="Undo confirmation"
            title={`Undo the ${status === "paymentConfirmed" ? "payment" : "credit"} confirmation?`}
            description={`${number} goes back to draft and can be edited again.`}
            pending={undoConfirmation.isPending}
            onConfirm={(close) => undoConfirmation.mutate(invoice.id, { onSuccess: close })}
          />
        )}
        {!isCancelled(status) && can("WARRANTY_INVOICES.CANCEL") && (status !== "finalized" || can("WARRANTY_INVOICES.REVERSE_ISSUE")) && (
          <ReasonButton
            icon={BanIcon}
            label={status === "finalized" ? "Reverse issue" : "Cancel"}
            title={status === "finalized" ? `Reverse the issue on ${number}?` : `Cancel ${number}?`}
            description={
              status === "finalized"
                ? `The invoice is cancelled and its delivery note too. The replacement unit goes back into stock (into the warehouse it left from, if it was issued), the faulty unit is no longer marked replaced, and ${claim.troubleshootNumber} goes back to waiting for its invoice, to be invoiced again or cancelled.`
                : `The invoice is cancelled and its scanned units are released. ${claim.troubleshootNumber} can be invoiced again.`
            }
            destructive
            pending={cancel.isPending}
            onConfirm={(reason, close) => cancel.mutate({ id: invoice.id, reason }, { onSuccess: close })}
          />
        )}
        {canFinalize && can("WARRANTY_INVOICES.FINALIZE") &&
          (unscanned > 0 ? (
            // The server refuses it too (SERIALS_MISSING).
            <TopBarButton icon={CheckIcon} label="Finalize" disabled title={`${unscanned} replacement unit(s) still to scan`} />
          ) : (
            <ConfirmButton
              icon={CheckIcon}
              label="Finalize"
              primary
              title={`Finalize ${number}?`}
              description="It gets its invoice number, the replacement is sold to the customer with its warranty, and a delivery note is made: the claim is issued when the warehouse issues that note. It can't be edited afterwards, only reversed."
              pending={finalize.isPending}
              onConfirm={(close) => finalize.mutate(invoice.id, { onSuccess: close })}
            />
          ))}
        {/* A cancelled invoice has no document to send. */}
        {!isCancelled(status) && (
          <PdfButtons
            fileName={`${number} ${customer.name}.pdf`}
            document={() =>
              import("./WarrantyInvoiceDocument").then((module) => (
                <module.WarrantyInvoiceDocument invoice={invoice} invoiceDate={invoiceDate} countryName={addressCountry(customer.country)} />
              ))
            }
          />
        )}
      </TopBarActions>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          {isDraft ? "Draft warranty invoice" : "Warranty invoice"} {number}
        </h1>
        <div className="flex flex-wrap gap-2">
          {isFree && <StatusPill>Free replacement</StatusPill>}
          {claim.isNonGp && <StatusPill>Bought elsewhere (non-GP)</StatusPill>}
          <StatusPill tone={statusTones[status]} dot>
            {status === "cancelledAfterFinalized" ? "Issue reversed" : statusLabels[status]}
          </StatusPill>
        </div>
      </div>
      {isDraft && (
        <p className="text-sm text-muted-foreground">
          A draft: scan the replacement unit, then {isFree ? "finalize it" : "confirm the fee's payment or credit and finalize it"}. Finalizing makes the
          delivery note the warehouse issues the unit with.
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
            <img src="/invoice-logo.png" alt={company.name} className="w-56 sm:w-72" />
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
              <p>* Invoice Type: Warranty Replacement</p>
              <p>
                * Troubleshoot Ref.:{" "}
                <DocumentLink permission="TROUBLESHOOTS.VIEW" to={`/troubleshoots/${claim.id}`}>
                  {claim.troubleshootNumber}
                </DocumentLink>
              </p>
              <p>{ssclNote}</p>
            </Box>
            {/* The unit taken back. */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[32rem] border text-xs">
                <thead className="border-b bg-muted/50 font-semibold">
                  <tr className="[&>th]:border-r [&>th]:px-2 [&>th]:py-2 [&>th]:last:border-r-0">
                    <th>Faulty Unit Replaced</th>
                    <th>Serial Number</th>
                    <th>Original Invoice</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="[&>td]:border-r [&>td]:px-2 [&>td]:py-2 [&>td]:last:border-r-0">
                    <td>{claim.model}</td>
                    <td className="font-mono">
                      {claim.serialNumber && invoice.oldSerialItemId ? (
                        <DocumentLink permission="SERIAL_ITEMS.VIEW" to={`/serial-items/${invoice.oldSerialItemId}`}>
                          {claim.serialNumber}
                        </DocumentLink>
                      ) : (
                        (claim.serialNumber ?? "-")
                      )}
                    </td>
                    <td>
                      {invoice.oldInvoiceNumber && invoice.oldInvoiceId ? (
                        <DocumentLink permission="INVOICES.VIEW" to={`/invoices/${invoice.oldInvoiceId}`}>
                          {invoice.oldInvoiceNumber}
                        </DocumentLink>
                      ) : (
                        (invoice.oldInvoiceNumber ?? "-")
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            {/* The replacement units and the fee, with the server's totals. */}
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
                    const picks = invoice.serialPicks.filter((pick) => pick.productId === item.productId)
                    const warranty = lineWarrantyWords(item)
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
                          {warranty && (
                            <span className="block text-muted-foreground">
                              Warranty - {warranty}
                              {item.warrantyEndsAt && ` (until ${format.date(item.warrantyEndsAt)})`}
                            </span>
                          )}
                          {picks.length > 0 && (
                            <span className="block font-mono text-muted-foreground">S/N: {picks.map((pick) => pick.serialItem.serialNumber).join(", ")}</span>
                          )}
                          {isDraft && item.trackingType === "serial" && picks.length < item.quantity && (
                            <span className="block text-destructive">{item.quantity - picks.length} unit(s) still to scan</span>
                          )}
                        </td>
                        <td className="text-center tabular-nums">{item.quantity}</td>
                        <td className="text-right tabular-nums">{format.money(item.unitPrice)}</td>
                        <td className="text-right tabular-nums">{format.money(item.subtotal)}</td>
                      </tr>
                    )
                  })}
                  {invoice.serviceCharge !== null && (
                    <tr>
                      <td className="text-center">{invoice.items.length + 1}</td>
                      <td>
                        Warranty Fee
                        {invoice.serviceTaxRate === 0 && <span className="block text-muted-foreground">No VAT added</span>}
                      </td>
                      <td className="text-center">1</td>
                      <td className="text-right tabular-nums">{format.money(invoice.serviceCharge)}</td>
                      <td className="text-right tabular-nums">{format.money(invoice.serviceCharge)}</td>
                    </tr>
                  )}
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
          <Info label="Status">{status === "cancelledAfterFinalized" ? "Issue reversed" : statusLabels[status]}</Info>
          <Info label="Draft number">{invoice.draftNumber}</Info>
          <Info label="Payment details">{invoice.paymentDetails}</Info>
          <Info label="Due date">{format.date(invoice.dueDate)}</Info>
          <Info label="Faulty unit's warranty ends">{claim.faultyWarrantyEndsAt && format.date(claim.faultyWarrantyEndsAt)}</Info>
          <Info label="Faulty unit sold">{claim.oldInvoiceFinalizedAt && format.date(claim.oldInvoiceFinalizedAt)}</Info>
          <Info label="Faulty unit received">{claim.faultyUnitReceived ? "Yes" : "No"}</Info>
          <Info label="Signed letter received">{claim.letterReceived ? "Yes" : "No"}</Info>
          {invoice.deliveryNote && (
            <Info label="Delivery note">
              <DocumentLink permission="DELIVERY_NOTES.VIEW" to={`/delivery-notes/${invoice.deliveryNote.id}`}>
                {invoice.deliveryNote.deliveryNoteNumber}
              </DocumentLink>
              {` · ${invoice.deliveryNote.status === "issued" ? "Issued: the replacement has left" : invoice.deliveryNote.status === "draft" ? "Waiting for the warehouse" : "Cancelled"}`}
            </Info>
          )}
          {claim.isNonGp && claim.customerName !== customer.name && <Info label="Name on the troubleshoot">{claim.customerName}</Info>}
          <Info label="Notes">{invoice.notes}</Info>
          <Info label="Branch">{branchName}</Info>
          <Info label="Created">{when(invoice.createdAt, invoice.creator)}</Info>
          {invoice.confirmedAt && (
            <Info label={isCredit ? "Credit confirmed" : "Payment confirmed"}>{when(invoice.confirmedAt, invoice.confirmer)}</Info>
          )}
          {invoice.finalizedAt && <Info label="Finalized">{when(invoice.finalizedAt, invoice.finalizer)}</Info>}
          {invoice.cancelledAt && (
            <Info label={status === "cancelledAfterFinalized" ? "Issue reversed" : "Cancelled"}>{when(invoice.cancelledAt, invoice.canceller)}</Info>
          )}
        </dl>
      </Card>
    </div>
  )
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

import {
  BadgeCheckIcon,
  BanIcon,
  BanknoteIcon,
  CalendarIcon,
  CheckIcon,
  FingerprintIcon,
  PencilIcon,
  ReceiptIcon,
  ScanBarcodeIcon,
  ShieldAlertIcon,
  TruckIcon,
  Undo2Icon,
  UserIcon,
  WalletIcon,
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
import { invoiceNumberOf, isCancelled, paymentMethodLabels, serialProgress, statusLabels, type InvoiceStatus } from "@/pages/MoneyDocuments/Invoices/types"
import { ConfirmButton } from "@/pages/MoneyDocuments/Quotations/QuotationPage"
import { ConfirmAction } from "@/pages/MoneyDocuments/RepairInvoices/RepairInvoicePage"

import {
  useCancelWarrantyInvoice,
  useConfirmWarrantyInvoiceCredit,
  useConfirmWarrantyInvoicePayment,
  useFinalizeWarrantyInvoice,
  useUndoWarrantyInvoiceConfirmation,
  useWarrantyInvoice,
} from "./api"
import { lineWarrantyWords, type WarrantyInvoice } from "./types"

const statusTones: Record<InvoiceStatus, PillTone> = {
  draft: "info",
  paymentConfirmed: "good",
  creditConfirmed: "good",
  finalized: "good",
  cancelled: "bad",
  cancelledAfterFinalized: "bad",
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
  const serialLines = serialProgress(invoice)
  const unscanned = serialLines.reduce((total, line) => total + line.item.quantity - line.picks.length, 0)
  // The printed date: the day it was finalized (a draft: the day it was made), in the company's timezone.
  const invoiceDate = new Intl.DateTimeFormat("en-US", { timeZone: settings?.timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(invoice.finalizedAt ?? invoice.createdAt),
  )

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <TopBarActions>
        <BackButton to="/warranty-invoices" label="Warranty invoices" />
        {isDraft && can("WARRANTY_INVOICES.EDIT") && <TopBarButton to={`/warranty-invoices/${invoice.id}/edit`} icon={PencilIcon} label="Edit" />}
        {isDraft && serialLines.length > 0 && can("WARRANTY_INVOICES.ADD_SERIALS") && (
          <TopBarButton
            to={`/warranty-invoices/${invoice.id}/serials`}
            icon={ScanBarcodeIcon}
            label="Scan replacement units"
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

      {/* Profile: the number and customer, then the figures checked first. */}
      <Card className="gap-0 py-0 shadow-card">
        <div className="bg-linear-to-br from-primary/15 via-chart-2/8 to-chart-5/10 p-5 sm:p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-16 max-w-64 min-w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-chart-2/15 px-4 text-chart-2">
              <span className="text-[0.65rem] font-medium tracking-widest uppercase opacity-80">{isDraft ? "Draft invoice" : "Warranty invoice"}</span>
              <span className="max-w-full truncate font-mono text-lg font-semibold">{number}</span>
            </div>
            <div className="min-w-0 space-y-2">
              <h1 className="truncate text-2xl font-semibold tracking-tight">{customer.name}</h1>
              <div className="flex flex-wrap gap-2">
                <StatusPill tone={statusTones[status]} dot>
                  {status === "cancelledAfterFinalized" ? "Issue reversed" : statusLabels[status]}
                </StatusPill>
                {isFree && <StatusPill>Free replacement</StatusPill>}
                {claim.isNonGp && <StatusPill>Bought elsewhere (non-GP)</StatusPill>}
              </div>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 divide-x border-t sm:grid-cols-4">
          <StatTile icon={CalendarIcon} tone="amber" label={isDraft ? "Created" : "Invoice date"} value={format.date(invoice.finalizedAt ?? invoice.createdAt)} />
          <StatTile icon={ShieldAlertIcon} tone="rose" label="Troubleshoot" value={claim.troubleshootNumber} />
          <StatTile icon={WalletIcon} tone="blue" label="Payment" value={invoice.paymentMethod ? paymentMethodLabels[invoice.paymentMethod] : "—"} />
          <StatTile icon={BanknoteIcon} tone="teal" label="Total" value={format.money(invoice.grandTotal)} />
        </div>
      </Card>

      {isDraft && (
        <p className="text-sm text-muted-foreground">
          A draft: scan the replacement unit, then {isFree ? "finalize it" : "confirm the fee's payment or credit and finalize it"}. Finalizing makes the
          delivery note the warehouse issues the unit with.
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <ReplacementCard invoice={invoice} />
        </div>

        <div className="space-y-5">
          <DetailCard title="Warranty claim" icon={ShieldAlertIcon} tone="rose" single>
            <Field label="Troubleshoot">
              <DocumentLink permission="TROUBLESHOOTS.VIEW" to={`/troubleshoots/${claim.id}`}>
                {claim.troubleshootNumber}
              </DocumentLink>
            </Field>
            <Field label="Faulty unit">
              {claim.model}
              {claim.serialNumber && (
                <span className="block font-mono text-xs">
                  {invoice.oldSerialItemId ? (
                    <DocumentLink permission="SERIAL_ITEMS.VIEW" to={`/serial-items/${invoice.oldSerialItemId}`}>
                      {claim.serialNumber}
                    </DocumentLink>
                  ) : (
                    claim.serialNumber
                  )}
                </span>
              )}
            </Field>
            <Field label="Sold on">
              {invoice.oldInvoiceNumber &&
                (invoice.oldInvoiceId ? (
                  <DocumentLink permission="INVOICES.VIEW" to={`/invoices/${invoice.oldInvoiceId}`}>
                    {invoice.oldInvoiceNumber}
                  </DocumentLink>
                ) : (
                  invoice.oldInvoiceNumber
                ))}
            </Field>
            <Field label="Its warranty ends">{claim.faultyWarrantyEndsAt && format.date(claim.faultyWarrantyEndsAt)}</Field>
            <Field label="Faulty unit received">{claim.faultyUnitReceived ? "Yes" : "No"}</Field>
            <Field label="Signed letter received">{claim.letterReceived ? "Yes" : "No"}</Field>
          </DetailCard>
          {invoice.deliveryNote && (
            <DetailCard title="Delivery note" icon={TruckIcon} tone="amber" single>
              <Field label="Delivery note">
                <DocumentLink permission="DELIVERY_NOTES.VIEW" to={`/delivery-notes/${invoice.deliveryNote.id}`}>
                  {invoice.deliveryNote.deliveryNoteNumber}
                </DocumentLink>
              </Field>
              <Field label="Status">{invoice.deliveryNote.status === "issued" ? "Issued: the replacement has left" : invoice.deliveryNote.status === "draft" ? "Waiting for the warehouse" : "Cancelled"}</Field>
            </DetailCard>
          )}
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
            {claim.isNonGp && claim.customerName !== customer.name && <Field label="Name on the troubleshoot">{claim.customerName}</Field>}
            <Field label="Payment details">{invoice.paymentDetails}</Field>
            <Field label="Due date">{format.date(invoice.dueDate)}</Field>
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
              <Field label={status === "cancelledAfterFinalized" ? "Issue reversed" : "Cancelled"}>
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

// The replacement products (each with its warranty, its scanned units and, once finalized, its warranty end) and the
// fee, with the server's totals.
function ReplacementCard({ invoice }: { invoice: WarrantyInvoice }) {
  const format = useFormat()
  const vatRate = invoice.serviceTaxRate ?? invoice.items[0]?.taxRate ?? 0
  return (
    <Card className="gap-0 py-0 shadow-card">
      <div className="flex items-center gap-3 border-b bg-linear-to-r from-chart-2/10 to-transparent px-5 py-3">
        <span className="flex size-8 items-center justify-center rounded-lg bg-chart-2/15 text-chart-2">
          <ReceiptIcon className="size-4" />
        </span>
        <h2 className="font-medium">Replacement</h2>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">Item</TableHead>
            <TableHead className="text-right">Quantity</TableHead>
            <TableHead>Warranty</TableHead>
            <TableHead className="pr-5 text-right">Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {invoice.items.map((item) => {
            const picks = invoice.serialPicks.filter((pick) => pick.productId === item.productId)
            const serialTracked = item.product.trackingType === "serial"
            return (
              <TableRow key={item.id}>
                <TableCell className="max-w-72 pl-5 align-top whitespace-normal">
                  <DocumentLink permission="PRODUCTS.VIEW" to={`/products/${item.productId}`}>
                    {item.product.sku}
                  </DocumentLink>
                  <span className="block text-sm">{item.description}</span>
                  {picks.length > 0 && (
                    <span className="block font-mono text-xs text-muted-foreground">{picks.map((pick) => pick.serialItem.serialNumber).join(", ")}</span>
                  )}
                  {invoice.status === "draft" && serialTracked && picks.length < item.quantity && (
                    <span className="block text-xs text-destructive">{item.quantity - picks.length} unit(s) still to scan</span>
                  )}
                </TableCell>
                <TableCell className="text-right align-top tabular-nums">{item.quantity}</TableCell>
                <TableCell className="max-w-64 align-top whitespace-normal">
                  {lineWarrantyWords(item)}
                  {item.warrantyEndsAt && <span className="block text-xs text-muted-foreground">Until {format.date(item.warrantyEndsAt)}</span>}
                </TableCell>
                <TableCell className="pr-5 text-right align-top tabular-nums">{format.money(item.lineTotal)}</TableCell>
              </TableRow>
            )
          })}
          <TableRow>
            <TableCell className="pl-5 font-medium">Fee</TableCell>
            <TableCell />
            <TableCell className="text-muted-foreground">{invoice.serviceCharge === null ? "No fee" : invoice.serviceTaxRate === 0 ? "No VAT added" : null}</TableCell>
            <TableCell className="pr-5 text-right tabular-nums">{format.money(invoice.serviceCharge ?? 0)}</TableCell>
          </TableRow>
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell colSpan={3} className="pl-5 text-right text-muted-foreground">
              Subtotal
            </TableCell>
            <TableCell className="pr-5 text-right tabular-nums">{format.money(invoice.subtotal)}</TableCell>
          </TableRow>
          <TableRow>
            <TableCell colSpan={3} className="pl-5 text-right text-muted-foreground">
              VAT ({vatRate}%)
            </TableCell>
            <TableCell className="pr-5 text-right tabular-nums">{format.money(invoice.taxTotal)}</TableCell>
          </TableRow>
          <TableRow>
            <TableCell colSpan={3} className="pl-5 text-right font-semibold">
              Total
            </TableCell>
            <TableCell className="pr-5 text-right font-semibold tabular-nums">{format.money(invoice.grandTotal)}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </Card>
  )
}

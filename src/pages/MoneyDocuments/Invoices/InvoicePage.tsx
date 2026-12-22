import { BanIcon, CheckIcon, PencilIcon, ScanBarcodeIcon, TruckIcon, Undo2Icon, UserCheckIcon, XIcon } from "lucide-react"
import { Fragment, useState, type ReactNode } from "react"
import { Link, Navigate, useParams } from "react-router-dom"
import { company } from "@/app/company"
import { useCan, useMe } from "@/app/auth"
import { useFormat, useSettings } from "@/app/settings"
import { DetailSkeleton } from "@/components/DetailCard"
import { warrantyLabel } from "@/pages/Products/types"
import { LineBreakdown } from "@/pages/MoneyDocuments/LineBreakdown"
import { QueryError, SetupNeeded } from "@/components/StatusView"
import { ApprovalHistory } from "@/components/ApprovalHistory"
import { ReasonButton } from "@/components/ReasonButton"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, PdfButtons, TopBarButton } from "@/components/TopBarButton"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ApiError } from "@/lib/http"
import { cn } from "@/lib/utils"
import { useBranchName } from "@/pages/Admin/api"
import { useAddressCountry } from "@/app/countries"
import { ProductThumbnail } from "@/pages/Products/ProductPicker"
import { ConfirmButton } from "@/components/ConfirmButton"
import { fromCents, toCents } from "@/pages/MoneyDocuments/preview"
import { DeliveryNoteStatusLabel } from "@/pages/DeliveryNotes/DeliveryNoteStatus"
import {
  useCancelInvoice,
  useCreateNewDeliveryNote,
  useDecideCancel,
  useFinalizeInvoice,
  useInvoice,
  useItemPreparers,
  useSetItemPreparer,
} from "./api"
import { InvoiceProgress, InvoiceStatusLabel } from "./InvoiceStatus"
import {
  fieldsOfType,
  hasCancelRequest,
  invoiceNumberOf,
  isCancelled,
  paymentMethodLabels,
  serialProgress,
  serialsStillNeeded,
  typeFieldLabels,
  typeFieldText,
  typeLabels,
  type Invoice,
} from "./types"

const backCardClass = "absolute inset-x-0 top-0 h-14 overflow-hidden rounded-2xl shadow-md shadow-primary/20"
const backCardFadeClass = "h-full bg-linear-to-r from-transparent via-card/35 to-card/70"
const glassCardClass =
  "relative gap-0 overflow-hidden border-white/60 bg-card/75 py-0 shadow-2xl shadow-primary/15 inset-shadow-sm inset-shadow-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-card/70 dark:shadow-black/40 dark:inset-shadow-white/10"
const glassEdgeClass =
  "pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent"
// The error code /invoices/:id answers for an invoice that lives on another page, and that page.
const ownPages: Partial<Record<string, string>> = { REPAIR_INVOICE: "/repair-invoices", WARRANTY_INVOICE: "/warranty-invoices" }

// The company's details (app/company.ts), as this document lays them out.
const sender = {
  address: company.street,
  city: `${company.city}, ${company.country}`,
  vatRegistration: `VAT Registration No: ${company.vatNumber}`,
  tin: `TIN No: ${company.tin}`,
  tel: company.phones,
  web: `${company.email} / ${company.website}`,
}

// VAT applies from 8 January 2024, as in the old system.
const VAT_FROM = "2024-01-08"

// Same colours as the status progress bar: draft blue, finalized teal, cancelled red.
const statusBand: Record<Invoice["status"], string> = {
  draft: "bg-status-open",
  prepared: "bg-status-confirmed",
  paymentConfirmed: "bg-status-confirmed",
  creditConfirmed: "bg-status-confirmed",
  finalized: "bg-status-done",
  cancelled: "bg-destructive",
  cancelledAfterPrepared: "bg-destructive",
  cancelledAfterFinalized: "bg-destructive",
}

export function InvoicePage() {
  const addressCountry = useAddressCountry()
  const { data: settings } = useSettings()
  const { id = "" } = useParams()
  const can = useCan()
  const format = useFormat()
  const { data: me } = useMe()
  const { data: invoice, isPending, isError, error } = useInvoice(id)
  const branchName = useBranchName(invoice?.branchId)
  const finalizeInvoice = useFinalizeInvoice()
  const cancelInvoice = useCancelInvoice()
  const createNewDeliveryNote = useCreateNewDeliveryNote()
  const decideCancel = useDecideCancel()

  // A repair's or warranty claim's invoice has its own page. Links that know only an invoice's id (a unit's invoice, a
  // claim's old invoice) land here, and the server says which it is.
  const ownPage = error instanceof ApiError ? ownPages[error.code] : undefined

  if (ownPage) return <Navigate to={`${ownPage}/${id}`} replace />

  if (isPending || isError) {
    return (
      <div className="mx-auto max-w-6xl">
        <TopBarActions>
          <BackButton to="/invoices" label="Invoices" />
        </TopBarActions>
        {isPending ? <DetailSkeleton label="Loading invoice" /> : <QueryError error={error} />}
      </div>
    )
  }

  const { status, quotation } = invoice

  const number = invoiceNumberOf(invoice)

  // A waiting request to cancel freezes the invoice until someone decides (the server refuses the rest meanwhile).
  const cancelAsked = hasCancelRequest(invoice)

  const isDraft = (status === "draft" || status === "prepared") && !cancelAsked

  const isFinalized = status === "finalized"

  // A sale is finalized only once prepared: its units scanned and its item preparer added (the server checks it too).
  const needsPreparer = invoice.type === "sales" && status !== "prepared"

  // A finalized invoice is cancelled only once its delivery note is (the server refuses and says so otherwise).
  const liveNote = invoice.deliveryNote && invoice.deliveryNote.status !== "cancelled" ? invoice.deliveryNote : null

  const liveNoteReason = !liveNote
    ? null
    : liveNote.status === "draft"
      ? `Cancel delivery note ${liveNote.deliveryNoteNumber} first`
      : `Delivery note ${liveNote.deliveryNoteNumber} can't be cancelled: the goods have left. This needs a customer return (not built yet).`

  const needsNewNote = isFinalized && !cancelAsked && invoice.deliveryNote?.status === "cancelled"

  // Who did it and when, e.g. "6 Nov 2026, 10:15 by Nimal".
  const when = (at: string | null, by: { name: string } | null) =>
    at ? `${format.dateTime(at)}${by ? ` by ${by.name}` : ""}` : "—"

  // The quotation's figure under the invoice's, when they differ.
  const quoted = (invoiceValue: number, quotationValue: number | undefined) =>
    quotationValue !== undefined && quotationValue !== invoiceValue ? (
      <span className="block text-xs text-muted-foreground">Quotation: {format.money(quotationValue)}</span>
    ) : null

  const { customer } = invoice

  const address = [customer.houseNumber, customer.street, customer.city, customer.district].filter(Boolean).join(", ")

  const invoicedOn = (invoice.finalizedAt ?? invoice.createdAt).slice(0, 10)

  const isVatApplicable = invoicedOn >= VAT_FROM

  const info: [string, string][] = [
    ["Invoice No", invoice.invoiceNumber ?? `${invoice.draftNumber} (draft)`],
    ["Date", format.date(invoice.finalizedAt ?? invoice.createdAt)],
    ["Due Date", format.date(invoice.dueDate)],
    ["Sales Person", invoice.salesManager.name],
    ...(invoice.paymentMethod
      ? ([
          [
            "Payment Method",
            `${paymentMethodLabels[invoice.paymentMethod]}${invoice.paymentDetails ? ` (${invoice.paymentDetails})` : ""}`,
          ],
        ] satisfies [string, string][])
      : []),
    ["Customer Code", customer.code],
    ...(quotation ? ([["Quotation No", quotation.quotationNumber]] satisfies [string, string][]) : []),
  ]

  const vatRate = invoice.items[0]?.taxRate ?? invoice.serviceTaxRate ?? 0

  // As on the printed invoice: the subtotal is after discounts, before VAT. An imported old service invoice is priced
  // by its charge instead.
  const sheetTotals: [string, number, number | undefined][] =
    invoice.serviceCharge !== null
      ? [
          ["Service Charge", invoice.serviceCharge, undefined],
          [`${vatRate}% VAT`, invoice.taxTotal, undefined],
        ]
      : [
          ["Subtotal", invoice.subtotal - invoice.discountTotal, undefined],
          [`${vatRate}% VAT`, invoice.taxTotal, undefined],
        ]

  const finalizeLabel = "Finalize & create delivery note"

  const quotationLine = (productId: string) => quotation?.items.find((line) => line.productId === productId)

  // Finalizing needs a scanned serial for every unit of the serial-tracked lines (the warehouse does it); the other
  // lines may have serials too, but don't need them.
  const unscanned = serialsStillNeeded(serialProgress(invoice))

  // The printed date: the day it was finalized (a draft: the day it was made), in the company's timezone.
  const invoiceDate = new Intl.DateTimeFormat("en-US", {
    timeZone: settings?.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(invoice.finalizedAt ?? invoice.createdAt))

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <TopBarActions>
        <BackButton to="/invoices" label="Invoices" />
        {isDraft && can("INVOICES.ADD_SERIALS") && (
          <TopBarButton
            tone={unscanned > 0 ? "main" : "soft"}
            to={`/invoices/${invoice.id}/serials`}
            icon={ScanBarcodeIcon}
            label={unscanned > 0 ? `Scan serial numbers (${unscanned} to go)` : "Add serial numbers"}
          />
        )}
        {isDraft && can("INVOICES.SET_PREPARER") && <PreparerDialog invoiceId={invoice.id} current={invoice.itemPreparerId} isPrepared={status === "prepared"} />}
        {isDraft && can("INVOICES.FINALIZE") && (unscanned > 0 || needsPreparer) && (
          <TopBarButton
            tone="main"
            icon={CheckIcon}
            label={finalizeLabel}
            disabled
            title={unscanned > 0 ? "Every unit of the serial-numbered lines needs its serial scanned first" : invoice.itemPreparerId ? "Add the item preparer again: the goods changed" : "Add the item preparer first"}
          />
        )}
        {isDraft && can("INVOICES.FINALIZE") && unscanned === 0 && !needsPreparer && (
          <ConfirmButton
            icon={CheckIcon}
            label={finalizeLabel}
            primary
            title={`${finalizeLabel} for ${number}?`}
            description={
              "Gives it its invoice number, commits its products (no longer available to sell; they leave the warehouse when the delivery note is issued) and starts their warranty. " +
              "It also creates a draft delivery note. It can't be edited after this."
            }
            pending={finalizeInvoice.isPending}
            onConfirm={(close) => finalizeInvoice.mutate(invoice.id, { onSuccess: close })}
          />
        )}
        {needsNewNote && can("INVOICES.CREATE_DELIVERY_NOTE") && (
          <ConfirmButton
            icon={TruckIcon}
            label="Create new delivery note"
            primary
            title={`Create a new delivery note for ${number}?`}
            description={`Delivery note ${invoice.deliveryNote?.deliveryNoteNumber} was cancelled. This makes a new draft note for the warehouse to verify and issue. Nothing else changes.`}
            pending={createNewDeliveryNote.isPending}
            onConfirm={(close) => createNewDeliveryNote.mutate(invoice.id, { onSuccess: close })}
          />
        )}
        {!isCancelled(status) && !isFinalized && !cancelAsked && !invoice.isImported && can("INVOICES.CANCEL") && (
          <ReasonButton
            icon={BanIcon}
            label="Cancel invoice"
            title={`Cancel ${number}?`}
            description="It is cancelled at once and its scanned serial numbers are released. This can't be undone."
            destructive
            pending={cancelInvoice.isPending}
            onConfirm={(reason, close) => cancelInvoice.mutate({ id: invoice.id, reason }, { onSuccess: close })}
          />
        )}
        {isFinalized && !cancelAsked && !invoice.isImported && can("INVOICES.CANCEL") && liveNoteReason && (
          <TopBarButton tone="danger" icon={BanIcon} label="Cancel invoice" disabled title={liveNoteReason} />
        )}
        {isFinalized && !cancelAsked && !invoice.isImported && can("INVOICES.CANCEL") && !liveNoteReason && (
          <ReasonButton
            icon={BanIcon}
            label="Cancel invoice"
            title={`Cancel ${number}?`}
            description={
              "When invoice cancellations need approval, this asks an approver and nothing changes until they decide. " +
              "Its products become available again. " +
              (quotation ? `Quotation ${quotation.quotationNumber} stays as it is. ` : "") +
              "This can't be undone."
            }
            destructive
            pending={cancelInvoice.isPending}
            onConfirm={(reason, close) => cancelInvoice.mutate({ id: invoice.id, reason }, { onSuccess: close })}
          />
        )}
        {cancelAsked && can("INVOICES.APPROVE_CANCEL") && (!isFinalized || can("INVOICES.CANCEL_FINALIZED")) && (
          <ConfirmButton
            icon={CheckIcon}
            label="Approve cancel"
            title={`Cancel ${number}?`}
            description={
              `Reason: ${invoice.cancelReason ?? ""}. ` +
              (isFinalized ? "Its products become available again. " : "") +
              "This can't be undone."
            }
            destructive
            pending={decideCancel.isPending}
            onConfirm={(close) => decideCancel.mutate({ id: invoice.id, decision: "approve" }, { onSuccess: close })}
          />
        )}
        {cancelAsked && can("INVOICES.REJECT_CANCEL") && (
          <ReasonButton
            icon={XIcon}
            label="Don't cancel"
            title={`Keep ${number}?`}
            description="The request is refused and the invoice stays as it is."
            pending={decideCancel.isPending}
            onConfirm={(reason, close) => decideCancel.mutate({ id: invoice.id, decision: "reject", reason }, { onSuccess: close })}
          />
        )}
        {cancelAsked && invoice.cancelRequestedBy === me?.id && (
          <ConfirmButton
            icon={Undo2Icon}
            label="Withdraw request"
            title="Withdraw your request to cancel?"
            description="The invoice stays as it is."
            pending={decideCancel.isPending}
            onConfirm={(close) => decideCancel.mutate({ id: invoice.id, decision: "withdraw" }, { onSuccess: close })}
          />
        )}
        {isDraft && can("INVOICES.EDIT") && (
          <TopBarButton to={`/invoices/${invoice.id}/edit`} icon={PencilIcon} label="Edit" />
        )}
        {/* A cancelled invoice has no document to send. */}
        {!isCancelled(status) && (
          <PdfButtons
            fileName={`${invoiceNumberOf(invoice)} ${invoice.customer.name}.pdf`}
            document={() =>
              import("./InvoiceDocument").then((module) =>
                <module.InvoiceDocument invoice={invoice} invoiceDate={invoiceDate} countryName={addressCountry(invoice.customer.country)} />,
              )
            }
          />
        )}
      </TopBarActions>
      {cancelAsked && (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
          <span className="font-medium text-destructive">Waiting for approval to cancel</span>, asked{" "}
          {when(invoice.cancelRequestedAt, invoice.cancelRequester)}: {invoice.cancelReason}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          {isDraft ? "Draft invoice" : "Invoice"} {number}
        </h1>
        <div className="w-full max-w-md">
          <InvoiceProgress invoice={invoice} />
        </div>
      </div>
      {/* The same sheet as the quotation page's, with the invoice's details and the quotation's figures where they
          differ. */}
      <div className="relative pt-3">
        <div aria-hidden className={cn(backCardClass, statusBand[status])}>
          <div className={backCardFadeClass} />
        </div>
        <Card className={glassCardClass}>
          <div className={glassEdgeClass} />
          <div className="flex flex-col gap-6 p-5 text-sm sm:p-8">
            {/* Letterhead: the logo, the company on the left, the invoice's details on the right. */}
            <img src="/document-logo.png" alt={company.name} className="w-48 sm:w-60" />
            <div className="flex flex-col gap-6 sm:flex-row sm:justify-between">
              <div className="space-y-5">
                <address className="text-xs leading-relaxed not-italic text-muted-foreground">
                  {sender.address}
                  <br />
                  {sender.city}
                  {isVatApplicable && (
                    <>
                      <br />
                      {sender.vatRegistration}
                      <br />
                      {sender.tin}
                    </>
                  )}
                  <br />
                  {sender.tel}
                  <br />
                  {sender.web}
                </address>
                <div>
                  <p className="mb-1.5 text-xs text-muted-foreground">Bill To:</p>
                  <div className="max-w-sm rounded-md border border-foreground/60 px-3 py-2.5 text-xs leading-relaxed">
                    <Link to={`/customers/${customer.id}`} className="font-medium text-primary hover:underline">
                      {customer.name}
                    </Link>
                    {(address || addressCountry(customer.country)) && (
                      <p>{[address, addressCountry(customer.country)].filter(Boolean).join(", ")}</p>
                    )}
                    {customer.phones.length > 0 && <p>{customer.phones.join(" / ")}</p>}
                    {customer.email && <p>{customer.email}</p>}
                    {isVatApplicable && customer.vatNumber && <p>VAT No: {customer.vatNumber}</p>}
                  </div>
                </div>
              </div>
              <div className="sm:w-64">
                <h2 className="mb-2 text-base font-semibold tracking-wide">INVOICE</h2>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
                  {info.map(([label, value]) => (
                    <div key={label} className="contents">
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd className="text-right">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
            {/* Lines. Only this table scrolls sideways on a phone. */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[44rem] border-y text-xs">
                <thead className="border-b font-semibold">
                  <tr className="[&>th]:px-2 [&>th]:py-3 [&>th]:text-center">
                    <th className="w-10">#</th>
                    <th>Item Description</th>
                    <th>Image</th>
                    <th>Qty.</th>
                    <th>Unit Price</th>
                    <th>Disc.</th>
                    <th>Total Disc.</th>
                    <th className="text-right!">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.items.map((item) => {
                    const fromQuotation = quotationLine(item.productId)
                    return (
                      <Fragment key={item.id}>
                        <tr className="[&>td]:px-2 [&>td]:pt-3 [&>td]:pb-1 [&>td]:text-center">
                          <td>{item.lineNo}</td>
                          <td className="leading-relaxed">
                            {item.description}
                            {item.product.description && item.product.description !== item.description && (
                              <span className="block text-muted-foreground">{item.product.description}</span>
                            )}
                            <span className="block text-muted-foreground">{item.product.sku}</span>
                            {quotation && !fromQuotation && <span className="block text-muted-foreground">Not on the quotation</span>}
                            {/* As the PDF: the period always, its end date once finalized. */}
                            {invoice.type !== "warranty" && item.warrantyMonths > 0 ? (
                              <span className="block text-muted-foreground">
                                Warranty Period - {warrantyLabel(item.warrantyMonths)}
                                {item.warrantyEndsAt && ` (until ${format.date(item.warrantyEndsAt)})`}
                              </span>
                            ) : (
                              item.warrantyEndsAt && (
                                <span className="block text-muted-foreground">Warranty until {format.date(item.warrantyEndsAt)}</span>
                              )
                            )}
                            <SerialList
                              picks={invoice.serialPicks.filter((pick) => pick.productId === item.productId)}
                              quantity={item.quantity}
                              showCount={isDraft && item.trackingType === "serial"}
                            />
                          </td>
                          <td>
                            <span className="inline-flex justify-center">
                              <ProductThumbnail src={item.product.imageUrl} alt={item.description} />
                            </span>
                          </td>
                          <td className="tabular-nums">
                            {item.quantity}
                            {fromQuotation && fromQuotation.quantity !== item.quantity && (
                              <span className="block text-muted-foreground">Quotation: {fromQuotation.quantity}</span>
                            )}
                          </td>
                          <td className="tabular-nums">
                            {format.money(item.unitPrice)}
                            {quoted(item.unitPrice, fromQuotation?.unitPrice)}
                          </td>
                          <td className="tabular-nums">
                            {item.discountType === "none"
                              ? "-"
                              : item.discountType === "percentage"
                                ? `${item.discountValue}%`
                                : format.money(item.discountValue)}
                          </td>
                          <td className="tabular-nums">{item.discountAmount ? format.money(item.discountAmount) : "-"}</td>
                          <td className="text-right! tabular-nums">{format.money(item.lineTotal - item.taxAmount)}</td>
                        </tr>
                        {/* How the saved line's amount is made up: the server's figures as they are. */}
                        <tr className="border-b last:border-b-0">
                          <td />
                          <td colSpan={7} className="px-2 pb-3">
                            <LineBreakdown
                              subtotal={item.subtotal}
                              discount={item.discountAmount}
                              taxable={fromCents(toCents(item.lineTotal) - toCents(item.taxAmount))}
                              vatRate={item.taxRate}
                              vat={item.taxAmount}
                              total={item.lineTotal}
                            />
                          </td>
                        </tr>
                      </Fragment>
                    )
                  })}
                  {invoice.items.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-2 py-4 text-center text-muted-foreground">
                        {invoice.serviceCharge !== null ? "Priced by its service charge." : "No lines."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <dl className="ml-auto grid w-full max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-2 text-xs">
              {sheetTotals.map(([label, value, quotationValue]) => (
                <div key={label} className="contents">
                  <dt className="text-right font-semibold uppercase">{label}</dt>
                  <dd className="text-right tabular-nums">
                    {format.money(value)}
                    {quoted(value, quotationValue)}
                  </dd>
                </div>
              ))}
              <dt className="border-t pt-2 text-right font-semibold uppercase">Total</dt>
              <dd className="border-t pt-2 text-right font-semibold tabular-nums">
                {format.money(invoice.grandTotal)}
                {quoted(invoice.grandTotal, quotation?.grandTotal)}
              </dd>
            </dl>
          </div>
        </Card>
      </div>
      {/* What the printed invoice leaves out: for staff. */}
      <Card className="gap-0 p-5 text-sm shadow-card">
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          {invoice.isImported && <Info label="Source">Imported from the old system (read only)</Info>}
          {invoice.type !== "sales" && <Info label="Type">{typeLabels[invoice.type]}</Info>}
          {fieldsOfType[invoice.type].map((field) => (
            <Info key={field} label={typeFieldLabels[field]}>
              {typeFieldText(invoice, field)}
            </Info>
          ))}
          <Info label="Quotation">
            {quotation && (
              <Link to={`/quotations/${quotation.id}`} className="text-primary hover:underline">
                {quotation.quotationNumber}
              </Link>
            )}
          </Info>
          <Info label="Draft number">{invoice.draftNumber}</Info>
          <Info label="Status">
            <InvoiceStatusLabel invoice={invoice} />
          </Info>
          <Info label="Delivery location">{invoice.deliveryLocation}</Info>
          {invoice.deliveryNote && (
            <Info label="Delivery note">
              {can("DELIVERY_NOTES.VIEW") ? (
                <Link to={`/delivery-notes/${invoice.deliveryNote.id}`} className="text-primary hover:underline">
                  {invoice.deliveryNote.deliveryNoteNumber}
                </Link>
              ) : (
                invoice.deliveryNote.deliveryNoteNumber
              )}{" "}
              (<DeliveryNoteStatusLabel status={invoice.deliveryNote.status} />)
            </Info>
          )}
          <Info label="Cost of lines">
            {invoice.items.length > 0 ? format.money(invoice.items.reduce((sum, item) => sum + item.unitCost * item.quantity, 0)) : null}
          </Info>
          <Info label="Notes">{invoice.notes}</Info>
          {quotation && <Info label="Quotation created">{format.dateTime(quotation.createdAt)}</Info>}
          <Info label="Branch">{branchName}</Info>
          <Info label="Created">{when(invoice.createdAt, invoice.creator)}</Info>
          {invoice.type === "sales" && <Info label="Item preparer">{invoice.itemPreparer?.name}</Info>}
          <Info label="Finalized">{when(invoice.finalizedAt, invoice.finalizer)}</Info>
          {isCancelled(status) && invoice.cancelRequestedAt && (
            <Info label="Cancel requested">{when(invoice.cancelRequestedAt, invoice.cancelRequester)}</Info>
          )}
          {isCancelled(status) && <Info label="Cancelled">{when(invoice.cancelledAt, invoice.canceller)}</Info>}
          {isCancelled(status) && <Info label="Cancel reason">{invoice.cancelReason}</Info>}
        </dl>
      </Card>
      {isDraft && unscanned > 0 && (
        <p className="text-sm text-destructive">
          {unscanned} unit(s) still need a serial number before the invoice can be finalized.
        </p>
      )}
      {isDraft && needsPreparer && <p className="text-sm text-destructive">Add the item preparer before the invoice can be finalized.</p>}
      {invoice.cancelApprovals.length > 0 && <ApprovalHistory approvals={invoice.cancelApprovals} />}
    </div>
  )
}

// Picks who prepared the goods, from Admin → Dropdowns (Item preparer on invoices).
// A draft whose goods changed after it was prepared keeps its preparer, who may prepare it again.
function PreparerDialog({ invoiceId, current, isPrepared }: { invoiceId: number; current: string | null; isPrepared: boolean }) {
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState("")
  const preparers = useItemPreparers(open)
  const setPreparer = useSetItemPreparer()

  const label = current && isPrepared ? "Change item preparer" : "Add item preparer"

  const onOpenChange = (next: boolean) => {
    if (next) setPicked(current ?? "")
    setOpen(next)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <TopBarButton icon={UserCheckIcon} label={label} />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>The person who prepared the items. The invoice can't be finalized without one.</DialogDescription>
        </DialogHeader>
        {preparers.error ? (
          <p className="text-sm text-destructive">Could not load the list: {preparers.error.message}</p>
        ) : !preparers.data ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : preparers.data.length === 0 ? (
          <SetupNeeded inline blocks="finalize this invoice" list="Item preparer on invoices" />
        ) : (
          <Select value={picked} onValueChange={setPicked}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select a person" />
            </SelectTrigger>
            <SelectContent>
              {preparers.data.map((user) => (
                <SelectItem key={user.id} value={user.id}>
                  {user.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Back</Button>
          </DialogClose>
          <Button
            disabled={picked === "" || (isPrepared && picked === current) || setPreparer.isPending}
            onClick={() => setPreparer.mutate({ id: invoiceId, userId: picked }, { onSuccess: () => setOpen(false) })}
          >
            {setPreparer.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// The serials of a line's units (and their accessories'), with "n / quantity scanned" on a draft's serial-tracked line.
function SerialList({ picks, quantity, showCount }: { picks: Invoice["serialPicks"]; quantity: number; showCount: boolean }) {
  if (!showCount && picks.length === 0) return null
  return (
    <span className="mt-1 block text-xs">
      {showCount && (
        <span className={picks.length < quantity ? "text-destructive" : "text-muted-foreground"}>
          {picks.length} / {quantity} serial(s) scanned
          {picks.length > 0 && ": "}
        </span>
      )}
      <span className="font-mono">
        {picks
          .map(({ serialItem }) =>
            [serialItem.serialNumber, ...serialItem.accessories.map((accessory) => `${accessory.accessory.name} ${accessory.serialNumber}`)].join(" · "),
          )
          .join(", ")}
      </span>
    </span>
  )
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words whitespace-pre-line">{children || "—"}</dd>
    </div>
  )
}

import { BanIcon, CheckIcon, CopyPlusIcon, FileTextIcon, PencilIcon, 
  RotateCcwIcon, Trash2Icon, Undo2Icon } from "lucide-react"
import { Fragment, type ReactNode } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { company } from "@/app/company"
import { useCan, type PermissionKey } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { ConfirmButton } from "@/components/ConfirmButton"
import { ReasonButton } from "@/components/ReasonButton"
import { DetailSkeleton } from "@/components/DetailCard"
import { LineBreakdown } from "@/pages/MoneyDocuments/LineBreakdown"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, PdfButtons, TopBarButton } from "@/components/TopBarButton"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { useBranchName } from "@/pages/Admin/api"
import { useAddressCountry } from "@/app/countries"
import { useQuotationInvoices } from "@/pages/MoneyDocuments/Invoices/api"
import {
  invoiceNumberOf,
  isCancelled as isInvoiceCancelled,
  statusLabels as invoiceStatusLabels,
  type InvoiceSummary,
} from "@/pages/MoneyDocuments/Invoices/types"
import { useDeleteQuotation, useQuotation, useUpdateQuotation } from "./api"
import { ProductThumbnail } from "@/pages/Products/ProductPicker"
import { QuotationProgress } from "./QuotationsPage"
import { fromCents, toCents } from "@/pages/MoneyDocuments/preview"
import { hasSpecialPrice, isCancelled, isConfirmedCancel, type Quotation, 
  type QuotationStatus, type SettableStatus } from "./types"

// Same colours as the status progress bar: open blue, confirmed green, invoiced teal, cancelled red.
function statusBand(status: QuotationStatus) {
  if (isCancelled(status)) return "bg-destructive"

  if (status === "expired") return "bg-chart-3"

  if (status === "paymentConfirmed" || status === "creditConfirmed") return "bg-status-confirmed"

  if (status === "invoiceCreated") return "bg-status-done"

  if (status === "active") return "bg-status-open"

  return "bg-muted-foreground/40"
}

const backCardClass = "absolute inset-x-0 top-0 h-14 overflow-hidden rounded-2xl shadow-md shadow-primary/20"
const backCardFadeClass = "h-full bg-linear-to-r from-transparent via-card/35 to-card/70"
const glassCardClass =
  "relative gap-0 overflow-hidden border-white/60 bg-card/75 py-0 shadow-2xl shadow-primary/15 inset-shadow-sm inset-shadow-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-card/70 dark:shadow-black/40 dark:inset-shadow-white/10"
const glassEdgeClass =
  "pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent"

// The company's details (app/company.ts), as this document lays them out.
const sender = {
  address: company.street,
  city: `${company.city}, ${company.country}`,
  vatRegistration: `VAT Registration No: ${company.vatNumber}`,
  tin: `TIN No: ${company.tin}`,
  tel: company.phones,
  web: `${company.email} / ${company.website}`,
}

// VAT applies to quotations dated from 8 January 2024, as in the old system.
const VAT_FROM = "2024-01-08"

export function QuotationPage() {
  const addressCountry = useAddressCountry()
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const can = useCan()
  const { data: quotation, isPending, isError, error } = useQuotation(id)
  const updateQuotation = useUpdateQuotation()
  const deleteQuotation = useDeleteQuotation()
  const invoices = useQuotationInvoices(Number(id), can("INVOICES.VIEW"))

  if (isPending || isError) {
    return (
      <div className="mx-auto max-w-6xl">
        <TopBarActions>
          <BackButton to="/quotations" label="Quotations" />
        </TopBarActions>
        {isPending ? <DetailSkeleton label="Loading quotation" /> : <QueryError error={error} />}
      </div>
    )
  }

  const { status, isDeleted } = quotation

  const number = quotation.quotationNumber

  // Expired is only a mark: an expired quotation is edited, confirmed and cancelled like an active one.
  const isOpen = status === "active" || status === "expired"

  const isActive = isOpen && !isDeleted

  const isConfirmed = status === "paymentConfirmed" || status === "creditConfirmed"

  // Each status change has its own permission, as the server checks. Once invoiced it can only be cancelled (below); a
  // deleted quotation has to be restored first.
  const canChangeStatus = (permission: PermissionKey) => can(permission) && status !== "invoiceCreated" && !isDeleted

  // Reopening a quotation cancelled after a confirmation also undoes that confirmation. One cancelled after invoiced
  // never reopens.
  const canReopen =
    canChangeStatus("QUOTATIONS.REOPEN") &&
    (status === "cancelled" || status === "expired" || (isConfirmedCancel(status) && can("QUOTATIONS.UNDO_CONFIRMATION")))

  // Only once its invoice is cancelled. When the invoices can't be read, the server refuses and says so.
  const canCancelInvoiced = can("QUOTATIONS.CANCEL") && status === "invoiceCreated" && !isDeleted

  const liveInvoice = invoices.data?.find((invoice) => !isInvoiceCancelled(invoice.status))

  const setStatus = (next: SettableStatus) => (close: () => void) =>
    updateQuotation.mutate({ id: quotation.id, status: next }, { onSuccess: close })

  return (
    <div className="space-y-5">
      <TopBarActions>
        <BackButton to="/quotations" label="Quotations" />
        {/* Opens the invoice form filled from this quotation; saving it makes a draft invoice and locks the quotation. */}
        {isConfirmed && !isDeleted && can("INVOICES.CREATE") && (
          <TopBarButton tone="main" to={`/invoices/create?quotationId=${quotation.id}`} icon={FileTextIcon} label="Create invoice" />
        )}
        {canChangeStatus("QUOTATIONS.CONFIRM_PAYMENT") && isOpen && (
          <ConfirmButton
            icon={CheckIcon}
            label="Confirm payment"
            primary
            title={`Confirm payment for ${number}?`}
            description="Records that the customer has paid this quotation. It can't be edited after this."
            pending={updateQuotation.isPending}
            onConfirm={setStatus("paymentConfirmed")}
          />
        )}
        {canChangeStatus("QUOTATIONS.CONFIRM_CREDIT") && isOpen && (
          <ConfirmButton
            icon={CheckIcon}
            label="Confirm credit"
            primary
            title={`Confirm credit for ${number}?`}
            description="Allows this quotation to go ahead on credit. It can't be edited after this."
            pending={updateQuotation.isPending}
            onConfirm={setStatus("creditConfirmed")}
          />
        )}
        {canChangeStatus("QUOTATIONS.UNDO_CONFIRMATION") && isConfirmed && (
          <ConfirmButton
            icon={Undo2Icon}
            label="Undo confirmation"
            title={`Undo the ${status === "paymentConfirmed" ? "payment" : "credit"} confirmation?`}
            description={`${number} goes back to Active and can be edited again.`}
            pending={updateQuotation.isPending}
            onConfirm={setStatus("active")}
          />
        )}
        {canReopen && (
          <ConfirmButton
            icon={RotateCcwIcon}
            label="Reopen"
            title={`Reopen ${number}?`}
            description="It goes back to Active and can be edited again."
            pending={updateQuotation.isPending}
            onConfirm={setStatus("active")}
          />
        )}
        {canChangeStatus("QUOTATIONS.CANCEL") && (isOpen || isConfirmed) && (
          <ReasonButton
            icon={BanIcon}
            label="Cancel quotation"
            title={`Cancel ${number}?`}
            description="It stays in the list as Cancelled. You can reopen it later. Say why it is cancelled."
            destructive
            pending={updateQuotation.isPending}
            onConfirm={(reason, close) =>
              updateQuotation.mutate({ id: quotation.id, status: "cancelled", cancelReason: reason }, { onSuccess: close })
            }
          />
        )}
        {canCancelInvoiced && liveInvoice && (
          <TopBarButton
            tone="danger"
            icon={BanIcon}
            label="Cancel quotation"
            disabled
            title={`Cancel invoice ${invoiceNumberOf(liveInvoice)} first`}
          />
        )}
        {canCancelInvoiced && !liveInvoice && (
          <ReasonButton
            icon={BanIcon}
            label="Cancel quotation"
            title={`Cancel ${number}?`}
            description="Only once its invoice is cancelled. It stays in the list as Cancelled after invoiced and can't be reopened. Say why it is cancelled."
            destructive
            pending={updateQuotation.isPending}
            onConfirm={(reason, close) =>
              updateQuotation.mutate({ id: quotation.id, status: "cancelled", cancelReason: reason }, { onSuccess: close })
            }
          />
        )}
        {isActive && can("QUOTATIONS.DELETE") && (
          <ConfirmButton
            icon={Trash2Icon}
            label="Delete"
            title={`Delete ${number}?`}
            description="It is hidden from the quotations list and keeps its lines. You can restore it from this page."
            destructive
            pending={deleteQuotation.isPending}
            onConfirm={() =>
              deleteQuotation.mutate(quotation.id, { onSuccess: () => navigate("/quotations", { replace: true }) })
            }
          />
        )}
        {isDeleted && can("QUOTATIONS.RESTORE") && (
          <TopBarButton
            icon={RotateCcwIcon}
            label="Restore"
            disabled={updateQuotation.isPending}
            onClick={() => updateQuotation.mutate({ id: quotation.id, isDeleted: false })}
          />
        )}
        {isActive && can("QUOTATIONS.EDIT") && (
          <TopBarButton to={`/quotations/${quotation.id}/edit`} icon={PencilIcon} label="Edit" />
        )}
        {/* A new quotation filled with this one's details, whatever its status. */}
        {can("QUOTATIONS.CREATE") && (
          <TopBarButton to={`/quotations/create?copyFrom=${quotation.id}`} icon={CopyPlusIcon} label="Copy as new" />
        )}
        {/* As in the old system, a cancelled quotation has no document to send. */}
        {!isCancelled(status) && (
          <PdfButtons
            fileName={`${number} ${quotation.customer.name}.pdf`}
            document={() =>
              import("./QuotationDocument").then((module) =>
                <module.QuotationDocument quotation={quotation} countryName={addressCountry(quotation.customer.country)} />,
              )
            }
          />
        )}
      </TopBarActions>
      <QuotationSheet quotation={quotation} invoices={invoices.data ?? []} />
    </div>
  )
}

// The page's body: the old system's quotation screen, laid out like the printed quotation.
function QuotationSheet({ quotation, invoices }: { quotation: Quotation; invoices: InvoiceSummary[] }) {
  const format = useFormat()
  const branchName = useBranchName(quotation.branchId)
  const addressCountry = useAddressCountry()

  const { customer, items } = quotation

  const isVatApplicable = quotation.quotationDate >= VAT_FROM

  const vatRate = items[0]?.taxRate ?? 0

  const address = [customer.houseNumber, customer.street, customer.city, customer.district].filter(Boolean).join(", ")

  const info: [string, string][] = [
    ["Quotation No", quotation.quotationNumber],
    ["Date", format.date(quotation.quotationDate)],
    ...(quotation.validUntil ? ([["Valid Until", format.date(quotation.validUntil)]] satisfies [string, string][]) : []),
    ["Sales Person", quotation.salesManager.name],
    ["Customer Code", customer.code],
  ]

  // The old screen's Subtotal is the lines after their discounts, before VAT.
  const totals: [string, number][] = [
    ["Subtotal", quotation.subtotal - quotation.discountTotal],
    [`${vatRate}% VAT`, quotation.taxTotal],
  ]

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          Quotation {quotation.quotationNumber}
          {quotation.isPreOrdered && <span className="text-primary"> (Pre-order)</span>}
        </h1>
        <div className="w-full max-w-md">
          <QuotationProgress status={quotation.status} isDeleted={quotation.isDeleted} />
        </div>
      </div>
      {quotation.status === "expired" && quotation.cancelReason && (
        <p className="rounded-md border border-chart-3/40 bg-chart-3/10 px-3 py-2 text-sm">
          <span className="font-medium text-chart-3">Expired: </span>
          {quotation.cancelReason}
          {quotation.cancelledAt && <span className="text-muted-foreground"> · {format.dateTime(quotation.cancelledAt)}</span>}
        </p>
      )}
      {isCancelled(quotation.status) && quotation.cancelReason && (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
          <span className="font-medium text-destructive">Cancelled: </span>
          {quotation.cancelReason}
          {quotation.cancelledAt && <span className="text-muted-foreground"> · {format.dateTime(quotation.cancelledAt)}</span>}
        </p>
      )}
      <div className="relative pt-3">
        <div aria-hidden className={cn(backCardClass, quotation.isDeleted ? "bg-muted-foreground/40" : statusBand(quotation.status))}>
          <div className={backCardFadeClass} />
        </div>
        <Card className={glassCardClass}>
          <div className={glassEdgeClass} />
          <div className="flex flex-col gap-6 p-5 text-sm sm:p-8">
            {/* Letterhead: the logo, the company on the left, the quotation's details on the right. */}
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
                    {customer.contactPerson && (
                      <p>
                        {customer.contactPerson}
                        {customer.contactPhones.length > 0 && ` · ${customer.contactPhones.join(" / ")}`}
                      </p>
                    )}
                    {isVatApplicable && customer.vatNumber && <p>VAT No: {customer.vatNumber}</p>}
                  </div>
                </div>
              </div>
              <div className="sm:w-64">
                <h2 className="mb-2 text-base font-semibold tracking-wide">QUOTATION</h2>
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
            {/* Lines, as on the printed quotation. Only this table scrolls sideways on a phone. */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[44rem] border-y text-xs">
                <thead className="border-b font-semibold">
                  <tr className="[&>th]:px-2 [&>th]:py-3 [&>th]:text-center">
                    <th className="w-10">#</th>
                    <th>Item Description</th>
                    <th>Image</th>
                    <th>Qty.</th>
                    <th>Unit Price</th>
                    <th>Special Price</th>
                    <th>Disc.</th>
                    <th>Total Disc.</th>
                    <th className="text-right!">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <Fragment key={item.id}>
                      <tr className="[&>td]:px-2 [&>td]:pt-3 [&>td]:pb-1 [&>td]:text-center">
                        <td>{item.lineNo}</td>
                        <td className="leading-relaxed">
                          {item.description}
                          {item.product.description && item.product.description !== item.description && (
                            <span className="block text-muted-foreground">{item.product.description}</span>
                          )}
                          <span className="block text-muted-foreground">{item.product.sku}</span>
                        </td>
                        <td>
                          <span className="inline-flex justify-center">
                            <ProductThumbnail src={item.product.imageUrl} alt={item.description} />
                          </span>
                        </td>
                        <td className="tabular-nums">{item.quantity}</td>
                        {/* The team sees the product's price and the special price; the PDF shows the customer only unitPrice. */}
                        <td className={cn("tabular-nums", hasSpecialPrice(item) && "text-muted-foreground line-through")}>
                          {format.money(item.listPrice ?? item.unitPrice)}
                        </td>
                        <td className="tabular-nums">{hasSpecialPrice(item) ? format.money(item.unitPrice) : "-"}</td>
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
                        <td colSpan={8} className="px-2 pb-3">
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
                  ))}
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={9} className="px-2 py-4 text-center text-muted-foreground">
                        No lines.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <dl className="ml-auto grid w-full max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-2 text-xs">
              {totals.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-right font-semibold uppercase">{label}</dt>
                  <dd className="text-right tabular-nums">{format.money(value)}</dd>
                </div>
              ))}
              <dt className="border-t pt-2 text-right font-semibold uppercase">Total</dt>
              <dd className="border-t pt-2 text-right font-semibold tabular-nums">{format.money(quotation.grandTotal)}</dd>
            </dl>
          </div>
        </Card>
      </div>
      {/* What the printed quotation leaves out: for staff. */}
      <Card className="gap-0 p-5 text-sm shadow-card">
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          <Info label="Delivery location">{quotation.deliveryLocation}</Info>
          {invoices.length > 0 && (
            <Info label="Invoices">
              {invoices.map((invoice) => (
                <Link key={invoice.id} to={`/invoices/${invoice.id}`} className="mr-3 text-primary hover:underline">
                  {invoiceNumberOf(invoice)} ({invoiceStatusLabels[invoice.status]})
                </Link>
              ))}
            </Info>
          )}
          <Info label="Terms">{quotation.terms}</Info>
          <Info label="Notes">{quotation.notes}</Info>
          <Info label="Branch">{branchName}</Info>
          <Info label="Created">{format.dateTime(quotation.createdAt)}</Info>
          <Info label="Modified">{quotation.modifiedAt && format.dateTime(quotation.modifiedAt)}</Info>
        </dl>
      </Card>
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

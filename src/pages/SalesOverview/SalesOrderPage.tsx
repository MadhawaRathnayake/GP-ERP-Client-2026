import {
  BanknoteIcon,
  FileTextIcon,
  FingerprintIcon,
  PackageCheckIcon,
  PackageIcon,
  ReceiptTextIcon,
  UserIcon,
  WalletIcon,
} from "lucide-react"
import { Link, useParams } from "react-router-dom"
import { useCan } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { DetailCard, DetailSkeleton, Field, StatTile } from "@/components/DetailCard"
import { DocumentLink } from "@/components/DocumentLink"
import { LifecycleBar } from "@/components/LifecycleBar"
import { QueryError } from "@/components/StatusView"
import { StatusPill, type PillTone } from "@/components/StatusPill"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton } from "@/components/TopBarButton"
import { Card } from "@/components/ui/card"
import { useBranchName } from "@/pages/Admin/api"
import { deliveryNoteStatusLabels } from "@/pages/DeliveryNotes/types"
import {
  isCancelled as isInvoiceCancelled,
  paymentDetailsLabels,
  paymentMethodLabels,
  statusLabels as invoiceStatusLabels,
  typeLabels,
} from "@/pages/MoneyDocuments/Invoices/types"
import { useSalesOrder } from "./api"
import { stageLabels, withStepLabels, type SalesOrder, type SalesOrderInvoice } from "./types"

// Red once stopped, green when every step is done, blue while under way: the bar's own colours.
function stageTone(order: SalesOrder): PillTone {
  if (order.steps.some((step) => step.state === "stopped")) return "bad"

  if (order.steps.every((step) => step.state === "done")) return "good"

  return "info"
}

// One sales order with everything its documents say, from the quotation to the delivery note. Read only: each document
// is changed on its own page.
export function SalesOrderPage() {
  const { id = "" } = useParams()
  const can = useCan()
  const format = useFormat()
  const { data: order, isPending, isError, error } = useSalesOrder(Number(id))
  const branchName = useBranchName(order?.branchId)

  if (isPending || isError) {
    return (
      <div className="mx-auto max-w-6xl">
        <TopBarActions>
          <BackButton to="/sales-overview" label="Sales overview" />
        </TopBarActions>
        {isPending ? <DetailSkeleton label="Loading order" /> : <QueryError error={error} />}
      </div>
    )
  }

  const { quotation, deliveryNote } = order

  const invoice = order.invoices.find((each) => each.id === order.invoice?.id) ?? null

  const earlierInvoices = order.invoices.filter((each) => each !== invoice)

  // "Cheque number and bank", "Bank": only for the methods that have details.
  const paymentDetailsLabel = invoice?.paymentMethod ? paymentDetailsLabels[invoice.paymentMethod] : undefined

  const person = (who: { name: string } | null, at: string | null) =>
    at && [format.dateTime(at), who?.name].filter(Boolean).join(" · ")

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <TopBarActions>
        <BackButton to="/sales-overview" label="Sales overview" />
      </TopBarActions>
      {/* Profile: the order number and customer, then the figures checked first. */}
      <Card className="gap-0 py-0 shadow-card">
        <div className="bg-linear-to-br from-primary/15 via-chart-2/8 to-chart-5/10 p-5 sm:p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-16 max-w-48 min-w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-chart-1/15 px-4 text-chart-1">
              <span className="text-[0.65rem] font-medium tracking-widest uppercase opacity-80">Order</span>
              <span className="max-w-full truncate font-mono text-lg font-semibold">{order.orderNumber}</span>
            </div>
            <div className="min-w-0 space-y-2">
              <h1 className="truncate text-2xl font-semibold tracking-tight">{order.customer.name}</h1>
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusPill>{typeLabels[order.type]}</StatusPill>
                <StatusPill tone={stageTone(order)} dot>
                  {stageLabels[order.stage]}
                </StatusPill>
              </div>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-3 divide-x border-t">
          <StatTile
            icon={BanknoteIcon}
            tone="blue"
            label={order.amount.source === "invoice" ? "Amount (invoice)" : "Amount (quotation)"}
            value={format.money(order.amount.value)}
          />
          <StatTile icon={ReceiptTextIcon} tone="teal" label="Quotation total" value={quotation ? format.money(quotation.grandTotal) : "None"} />
          <StatTile
            icon={WalletIcon}
            tone="amber"
            label="Invoice total"
            value={invoice && !isInvoiceCancelled(invoice.status) ? format.money(invoice.grandTotal) : "Not yet"}
          />
        </div>
      </Card>
      <Card className="p-5 shadow-card sm:p-6">
        <LifecycleBar steps={withStepLabels(order.steps)} label={stageLabels[order.stage]} />
      </Card>
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <DetailCard title="Quotation" icon={ReceiptTextIcon} tone="blue">
            {quotation ? (
              <>
                <Field label="Number">
                  <DocumentLink permission="QUOTATIONS.VIEW" to={`/quotations/${quotation.id}`}>
                    {quotation.quotationNumber}
                  </DocumentLink>
                </Field>
                <Field label="Date">{format.date(quotation.quotationDate)}</Field>
                <Field label="Total">{format.money(quotation.grandTotal)}</Field>
                <Field label="Valid until">{quotation.validUntil && format.date(quotation.validUntil)}</Field>
                <Field label="Created by">{quotation.creator?.name}</Field>
                <Field label="Payment / credit confirmed by">{quotation.confirmedBy?.name}</Field>
              </>
            ) : (
              <p className="text-muted-foreground sm:col-span-2">No quotation: this order started with a direct invoice.</p>
            )}
          </DetailCard>
          <DetailCard title="Invoice" icon={FileTextIcon} tone="teal">
            {invoice ? (
              <>
                <Field label="Number">
                  <InvoiceLink invoice={invoice} />
                </Field>
                <Field label="Status">{invoiceStatusLabels[invoice.status]}</Field>
                <Field label="Created">{person(invoice.creator, invoice.createdAt)}</Field>
                <Field label="Finalized">{person(invoice.finalizer, invoice.finalizedAt)}</Field>
                {invoice.cancelledAt && <Field label="Cancelled">{person(invoice.canceller, invoice.cancelledAt)}</Field>}
                <Field label="Due date">{format.date(invoice.dueDate)}</Field>
                <Field label="Total">{format.money(invoice.grandTotal)}</Field>
                <Field label="Payment method">{invoice.paymentMethod && paymentMethodLabels[invoice.paymentMethod]}</Field>
                {paymentDetailsLabel && <Field label={paymentDetailsLabel}>{invoice.paymentDetails}</Field>}
                {invoice.isImported && <Field label="Source">Imported from the old system</Field>}
                {earlierInvoices.length > 0 && (
                  <Field label="Earlier invoices" wide>
                    <ul className="space-y-1">
                      {earlierInvoices.map((earlier) => (
                        <li key={earlier.id} className="flex flex-wrap items-baseline gap-x-2">
                          <InvoiceLink invoice={earlier} />
                          <span className="text-sm text-muted-foreground">
                            {invoiceStatusLabels[earlier.status]}
                            {earlier.cancelledAt && ` ${format.date(earlier.cancelledAt)}`}
                            {earlier.canceller && ` by ${earlier.canceller.name}`}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </Field>
                )}
              </>
            ) : (
              <p className="text-muted-foreground sm:col-span-2">Not invoiced yet.</p>
            )}
          </DetailCard>
          <DetailCard title="Delivery note" icon={PackageCheckIcon} tone="amber">
            {deliveryNote ? (
              <>
                <Field label="Number">
                  <DocumentLink permission="DELIVERY_NOTES.VIEW" to={`/delivery-notes/${deliveryNote.id}`}>
                    {deliveryNote.deliveryNoteNumber}
                  </DocumentLink>
                </Field>
                <Field label="Status">{deliveryNoteStatusLabels[deliveryNote.status]}</Field>
                <Field label="Item verifier">{deliveryNote.itemVerifier}</Field>
                <Field label="Item issuer">{deliveryNote.itemIssuer}</Field>
                <Field label="Made">{format.dateTime(deliveryNote.createdAt)}</Field>
                <Field label="Issued">{deliveryNote.issuedAt && format.dateTime(deliveryNote.issuedAt)}</Field>
                <Field label="Delivered">
                  {deliveryNote.deliveredAt && `${format.dateTime(deliveryNote.deliveredAt)}${deliveryNote.deliveredBy ? ` by ${deliveryNote.deliveredBy}` : ""}`}
                </Field>
              </>
            ) : (
              <p className="text-muted-foreground sm:col-span-2">
                {order.type === "service"
                  ? "Service orders have no delivery note."
                  : "None yet: it is made when the invoice is finalized."}
              </p>
            )}
          </DetailCard>
          <ProductsCard order={order} />
        </div>
        <div className="space-y-5">
          <DetailCard title="Customer and payment" icon={UserIcon} tone="rose" single>
            <Field label="Customer">
              {can("CUSTOMERS.VIEW") ? (
                <Link to={`/customers/${order.customer.id}`} className="text-primary hover:underline">
                  {order.customer.name}
                </Link>
              ) : (
                order.customer.name
              )}
              <span className="block font-mono text-xs text-muted-foreground">{order.customer.code}</span>
            </Field>
            <Field label="Sales manager">{order.salesManager.name}</Field>
            <Field label="Delivery location">{order.deliveryLocation}</Field>
          </DetailCard>
          <DetailCard title="Record" icon={FingerprintIcon} tone="violet" single>
            <Field label="Order number">
              <span className="font-mono">{order.orderNumber}</span>
            </Field>
            <Field label="Branch">{branchName}</Field>
            <Field label="Started">{format.dateTime(order.createdAt)}</Field>
          </DetailCard>
        </div>
      </div>
    </div>
  )
}

function InvoiceLink({ invoice }: { invoice: SalesOrderInvoice }) {
  const note = isInvoiceCancelled(invoice.status) ? "cancelled" : invoice.status === "draft" ? "draft" : undefined

  return (
    <DocumentLink permission="INVOICES.VIEW" to={`/invoices/${invoice.id}`} note={note}>
      {invoice.number}
    </DocumentLink>
  )
}

// The current invoice's lines (else the quotation's) as name and amount, then the totals.
function ProductsCard({ order }: { order: SalesOrder }) {
  const format = useFormat()

  const { totals } = order

  const sums: [string, number][] = [
    ["Subtotal", totals.subtotal],
    ["Discount", -totals.discountTotal],
    ["VAT", totals.taxTotal],
  ]

  return (
    <DetailCard title={order.linesFrom === "invoice" ? "Products (invoice)" : "Products (quotation)"} icon={PackageIcon} tone="violet" single>
      {totals.serviceCharge !== null && (
        <div className="flex items-start justify-between gap-4">
          <dt>Service charge</dt>
          <dd className="tabular-nums">{format.money(totals.serviceCharge)}</dd>
        </div>
      )}
      {order.lines.map((line) => (
        <div key={line.lineNo} className="flex items-start justify-between gap-4">
          <dt className="min-w-0">
            <span className="block">{line.description}</span>
            <span className="block text-xs text-muted-foreground">
              {line.sku} · {line.quantity} × {format.money(line.unitPrice)}
              {line.discountAmount > 0 && ` · ${format.money(line.discountAmount)} off`}
            </span>
          </dt>
          <dd className="shrink-0 tabular-nums">{format.money(line.lineTotal)}</dd>
        </div>
      ))}
      <div className="space-y-1 border-t pt-3 text-sm">
        {sums.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 text-muted-foreground">
            <dt>{label}</dt>
            <dd className="tabular-nums">{format.money(value)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 font-semibold">
          <dt>Total</dt>
          <dd className="tabular-nums">{format.money(totals.grandTotal)}</dd>
        </div>
      </div>
    </DetailCard>
  )
}

import { zodResolver } from "@hookform/resolvers/zod"
import { MailIcon, MapPinIcon, PhoneIcon, SaveIcon, TriangleAlertIcon, UserIcon } from "lucide-react"
import { useMemo, type BaseSyntheticEvent, type ReactNode } from "react"
import { useForm, useWatch, type UseFormReturn } from "react-hook-form"
import { useNavigate, useSearchParams } from "react-router-dom"
import { z } from "zod"

import { useCan, useMe } from "@/app/auth"
import { useSettings } from "@/app/settings"
import { PageLoader } from "@/components/PageLoader"
import { NoAccessPage, QueryError, SetupNeeded } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, TopBarButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useCustomers } from "@/pages/Customers/api"
import type { DocumentAmounts } from "@/pages/MoneyDocuments/documentAmounts"
import { lineSchema, toItemInput } from "@/pages/MoneyDocuments/lineForm"
import { LinesEditor } from "@/pages/MoneyDocuments/LinesEditor"
import { fromCents, previewAmounts, toCents, vatRateFor } from "@/pages/MoneyDocuments/preview"
import { TotalsChangedDialog } from "@/pages/MoneyDocuments/TotalsChangedDialog"
import { useTotalsCheck } from "@/pages/MoneyDocuments/totalsCheck"
import { useQuotation } from "@/pages/MoneyDocuments/Quotations/api"
import { CustomerDetail } from "@/pages/MoneyDocuments/Quotations/CreateQuotationPage"
import { useProducts } from "@/pages/Products/api"
import { CustomerPicker } from "@/pages/Customers/CustomerPicker"
import { paymentTermsLabels, type Quotation, type QuotationItem, type SalesManager } from "@/pages/MoneyDocuments/Quotations/types"

import { useCreateDirectInvoice, useCreateInvoice, useInvoiceSalesManagers } from "./api"
import {
  paymentDetailsLabels,
  paymentMethodLabels,
  type Invoice,
  type InvoiceFields,
  type NewDirectInvoice,
  type QuotationLine,
} from "./types"

const schema = z
  .object({
    // The header: copied from the quotation (shown, not edited) unless the invoice is made without one.
    customerId: z.string().min(1, "Choose a customer"),
    salesManagerId: z.string().min(1, "Choose a sales manager"),
    paymentTerms: z.enum(["", "cashOnDelivery", "advancePayment"]),
    deliveryLocation: z.string().trim().max(500),
    // What the invoice itself asks for. "" = not set.
    paymentMethod: z.enum(["", "cash", "credit", "cheque", "bankTransfer"]),
    paymentDetails: z.string().trim().max(200),
    dueDate: z.string().min(1, "Choose the due date"),
    notes: z.string().trim().max(2000),
    lines: z.array(lineSchema).min(1, "Add at least one product").max(200, "Up to 200 products"),
  })
  .refine((values) => values.paymentMethod !== "", { path: ["paymentMethod"], message: "Choose the payment method" })

type InvoiceValues = z.infer<typeof schema>

// The header fields a quotation and an invoice share, shown read-only on the form.
type Header = Pick<Quotation, "customerId" | "salesManagerId" | "salesManager" | "paymentTerms" | "deliveryLocation"> & { customer: Pick<Quotation["customer"], "code" | "name" | "houseNumber" | "street" | "city" | "district" | "phones" | "email"> }

// Where the form starts from: a confirmed quotation (create), a saved draft (edit), or nothing (create without a
// quotation, with INVOICES.CREATE_DIRECT, where the header is chosen on the form).
export type InvoiceSource =
  | { kind: "quotation"; quotation: Quotation }
  | { kind: "invoice"; invoice: Invoice }
  | { kind: "direct"; salesManagers: SalesManager[] }

type DirectHeader = Omit<NewDirectInvoice, keyof InvoiceFields>

interface InvoiceFormProps {
  title: string
  submitLabel: string
  pending: boolean
  source: InvoiceSource
  // header is set only for an invoice made without a quotation. Rejects when the server refuses, so the form can show
  // the server's figures when they differ from its own.
  onSubmit: (fields: InvoiceFields, header: DirectHeader | null) => Promise<unknown>
}

export function CreateInvoicePage() {
  const can = useCan()
  const [searchParams] = useSearchParams()
  const quotationId = searchParams.get("quotationId")

  return (
    <div className="space-y-4">
      <TopBarActions>
        <BackButton to={quotationId ? `/quotations/${quotationId}` : "/invoices"} label={quotationId ? "Quotation" : "Invoices"} />
      </TopBarActions>
      {quotationId ? (
        can("INVOICES.CREATE") ? <CreateFromQuotation quotationId={quotationId} /> : <NoAccessPage />
      ) : can("INVOICES.CREATE_DIRECT") ? (
        <CreateDirect />
      ) : (
        <NoAccessPage />
      )}
    </div>
  )
}

function CreateFromQuotation({ quotationId }: { quotationId: string }) {
  const navigate = useNavigate()
  const quotation = useQuotation(quotationId)
  const createInvoice = useCreateInvoice()

  if (quotation.isPending) return <PageLoader />
  if (quotation.isError) return <QueryError error={quotation.error} />
  const { status, isDeleted, quotationNumber } = quotation.data
  // The server refuses the others too; say why instead of showing a form that can't be saved.
  if ((status !== "paymentConfirmed" && status !== "creditConfirmed") || isDeleted) {
    return (
      <p className="text-sm text-muted-foreground">
        {status === "invoiceCreated"
          ? `Quotation ${quotationNumber} already has an invoice.`
          : `Only a payment- or credit-confirmed quotation can be invoiced; ${quotationNumber} isn't.`}
      </p>
    )
  }
  return (
    <InvoiceForm
      title={`Create invoice for quotation ${quotationNumber}`}
      submitLabel="Save as draft"
      pending={createInvoice.isPending}
      source={{ kind: "quotation", quotation: quotation.data }}
      onSubmit={(fields) =>
        createInvoice
          .mutateAsync({ quotationId: quotation.data.id, ...fields })
          .then((created) => navigate(`/invoices/${created.id}`))
      }
    />
  )
}

function CreateDirect() {
  const navigate = useNavigate()
  const salesManagers = useInvoiceSalesManagers(true)
  const createInvoice = useCreateDirectInvoice()

  if (salesManagers.isPending) return <PageLoader />
  if (salesManagers.isError) return <QueryError error={salesManagers.error} />
  if (salesManagers.data.length === 0) {
    return <SetupNeeded blocks="create an invoice without a quotation" list="Sales manager on quotations" />
  }
  return (
    <InvoiceForm
      title="Create invoice"
      submitLabel="Save as draft"
      pending={createInvoice.isPending}
      source={{ kind: "direct", salesManagers: salesManagers.data }}
      onSubmit={async (fields, header) => {
        if (!header) return
        const created = await createInvoice.mutateAsync({ ...header, ...fields })
        navigate(`/invoices/${created.id}`)
      }}
    />
  )
}

type SavedLine = Pick<QuotationItem, "productId" | "product" | "description" | "unitPrice" | "quantity" | "discountType" | "discountValue">

// A saved line as a form line: its price is the saved unit price, and no special price.
const toLine = (item: SavedLine) => ({
  productId: item.productId,
  sku: item.product.sku,
  description: item.description,
  price: item.unitPrice,
  quantity: String(item.quantity),
  specialPrice: "",
  discount: item.discountType === "none" ? "" : String(item.discountValue),
  discountType: item.discountType === "fixed" ? ("fixed" as const) : ("percentage" as const),
})

// Shared by the create and edit pages. Only the payment fields, notes and the lines (prices, quantities, discounts) can
// be changed; the header is the quotation's.
export function InvoiceForm({ title, submitLabel, pending, source, onSubmit }: InvoiceFormProps) {
  const { data: me } = useMe()
  const { data: settings } = useSettings()
  const products = useProducts()
  const totalsCheck = useTotalsCheck<InvoiceValues>()
  const header: Header | null =
    source.kind === "quotation" ? source.quotation : source.kind === "invoice" ? source.invoice : null
  const invoice = source.kind === "invoice" ? source.invoice : undefined
  const savedItems: SavedLine[] = source.kind === "quotation" ? source.quotation.items : (invoice?.items ?? [])
  // The quotation's own figures, shown next to the invoice's prices.
  const quotationLines: QuotationLine[] =
    source.kind === "quotation" ? source.quotation.items : (invoice?.quotation?.items ?? [])

  const form = useForm<InvoiceValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      customerId: header?.customerId ?? "",
      // An invoice without a quotation starts with the signed-in user when they're one of the sales managers.
      salesManagerId:
        header?.salesManagerId ??
        (source.kind === "direct" ? source.salesManagers.find((manager) => manager.id === me?.id)?.id : undefined) ??
        "",
      paymentTerms: header ? (header.paymentTerms ?? "") : "cashOnDelivery",
      deliveryLocation: header?.deliveryLocation ?? "",
      paymentMethod: invoice?.paymentMethod ?? "",
      paymentDetails: invoice?.paymentDetails ?? "",
      // A new invoice is due today (company timezone, YYYY-MM-DD) unless changed.
      dueDate: invoice?.dueDate ?? new Date().toLocaleDateString("en-CA", { timeZone: settings?.timezone }),
      notes: invoice?.notes ?? "",
      lines: savedItems.map(toLine),
    },
  })
  const hasErrors = Object.keys(form.formState.errors).length > 0
  // Selects and the lines table can't take focus, so react-hook-form can't scroll to them: show the first error instead.
  const showFirstError = (_errors: unknown, event?: BaseSyntheticEvent) => {
    const formElement = event?.target as HTMLFormElement | undefined
    requestAnimationFrame(() => {
      const first = formElement?.querySelector<HTMLElement>('[aria-invalid="true"], [data-slot="form-message"], [role="alert"]')
      first?.scrollIntoView({ behavior: "smooth", block: "center" })
      first?.focus({ preventScroll: true })
    })
  }
  const lineValues = useWatch({ control: form.control, name: "lines" })
  const paymentMethod = useWatch({ control: form.control, name: "paymentMethod" })
  const detailsLabel = paymentMethod ? paymentDetailsLabels[paymentMethod] : undefined

  const productsById = useMemo(() => new Map(products.data?.map((product) => [product.id, product])), [products.data])
  const quotationPrice = (productId: string) => quotationLines.find((line) => line.productId === productId)?.unitPrice
  // The figures the server will save, worked out the same way (MoneyDocuments/preview.ts), with the VAT rates
  // it will use (GP-ERP-Server docs/plans/document-amounts.md D8): a product on the quotation keeps the quotation's
  // rate; any other follows the quotation's method, or for an invoice without a quotation the company setting now.
  const quotationVatMethod = source.kind === "quotation" ? source.quotation.vatMethod : invoice?.quotation?.vatMethod
  const rateOf = (line: { productId: string }) => {
    if (!settings) return 0n
    const quoted = quotationLines.find((quotationLine) => quotationLine.productId === line.productId)?.taxRate
    if (quoted !== undefined) return toCents(quoted)
    return vatRateFor({ vatRate: settings.vatRate, vatMethod: quotationVatMethod ?? settings.vatMethod }, productsById.get(line.productId)?.vatRate)
  }
  const preview = settings ? previewAmounts(lineValues, rateOf) : null

  const submit = (values: InvoiceValues) => {
    const shown = settings ? previewAmounts(values.lines, rateOf) : null
    save(values, shown ? fromCents(shown.grandTotal) : undefined, shown)
  }

  // expectedGrandTotal: the total the user saw (`shown`). The server saves only if its own is the same, to the cent.
  const save = (values: InvoiceValues, expectedGrandTotal: number | undefined, shown: DocumentAmounts | null) => {
    // The schema refuses an empty payment method; this only narrows its type.
    if (values.paymentMethod === "") return
    const fields: InvoiceFields = {
      paymentMethod: values.paymentMethod,
      paymentDetails: (paymentDetailsLabels[values.paymentMethod] && values.paymentDetails) || null,
      dueDate: values.dueDate,
      notes: values.notes || null,
      items: values.lines.map(toItemInput),
      expectedGrandTotal,
    }
    onSubmit(
      fields,
      source.kind === "direct"
        ? {
            customerId: values.customerId,
            salesManagerId: values.salesManagerId,
            paymentTerms: values.paymentTerms || null,
            deliveryLocation: values.deliveryLocation || null,
          }
        : null,
    ).catch(totalsCheck.onSaveError(values, shown))
  }

  // Set when the server's figures differed from the form's: nothing was saved, and a dialog shows them.
  const changed = totalsCheck.changed

  return (
    <Form {...form}>
      {/* Also at the end of the form. The top bar is outside the <form>; `form` ties the button to it. */}
      <TopBarActions>
        <TopBarButton
          tone="main"
          type="submit"
          form="invoice-form"
          icon={SaveIcon}
          label={pending ? "Saving…" : submitLabel}
          disabled={pending || (invoice !== undefined && !form.formState.isDirty)}
        />
      </TopBarActions>
      <form id="invoice-form" onSubmit={form.handleSubmit(submit, showFirstError)} className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>{title}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {header ? (
              <HeaderDetails header={header} />
            ) : (
              source.kind === "direct" && <DirectHeaderFields form={form} salesManagers={source.salesManagers} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Payment</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="paymentMethod"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Payment method</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Choose a payment method" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {Object.entries(paymentMethodLabels).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="dueDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Due date</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {detailsLabel && (
              <FormField
                control={form.control}
                name="paymentDetails"
                render={({ field }) => (
                  <FormItem className="sm:col-start-1">
                    <FormLabel>{detailsLabel}</FormLabel>
                    <FormControl>
                      <Input placeholder={paymentMethod === "cheque" ? "e.g. 123456 - ABC Bank" : "Optional"} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Notes</FormLabel>
                  <FormControl>
                    <Input placeholder="Optional, internal only" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Products</CardTitle>
          </CardHeader>
          <CardContent>
            <LinesEditor
              preview={preview}
              productsById={productsById}
              savedImage={(productId) => savedItems.find((item) => item.productId === productId)?.product.imageUrl}
              quotedPrice={quotationLines.length > 0 ? quotationPrice : undefined}
              shortStock="error"
            />
          </CardContent>
        </Card>

        <div className="flex items-center justify-end gap-3">
          {hasErrors && <p className="text-sm text-destructive">Fill in the fields marked in red above.</p>}
          <Button type="submit" variant="positive" disabled={pending || (invoice !== undefined && !form.formState.isDirty)}>
            <SaveIcon />
            {pending ? "Saving…" : submitLabel}
          </Button>
        </div>
      </form>

      {changed && (
        <TotalsChangedDialog
          figures={changed.figures}
          shown={changed.shown}
          descriptions={changed.values.lines.map((line) => line.description)}
          pending={pending}
          onClose={totalsCheck.clear}
          onSave={() => {
            totalsCheck.clear()
            save(changed.values, changed.figures.grandTotal, null)
          }}
        />
      )}
    </Form>
  )
}

// The header as copied from the quotation: shown, not edited.
function HeaderDetails({ header }: { header: Header }) {
  const { customer } = header
  const address = [customer.houseNumber, customer.street, customer.city, customer.district].filter(Boolean).join(", ")
  const rows: [string, ReactNode][] = [
    ["Sales manager", header.salesManager.name],
    ["Payment terms", header.paymentTerms ? paymentTermsLabels[header.paymentTerms] : "—"],
    ["Delivery location", <span className="whitespace-pre-line">{header.deliveryLocation ?? "—"}</span>],
  ]
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[2fr_3fr]">
        <div className="space-y-1">
          <p className="flex items-center gap-2 text-sm font-medium">
            <UserIcon className="size-4 text-primary" />
            Customer
          </p>
          <p>
            {customer.code} - {customer.name}
          </p>
        </div>
        <div className="grid gap-3 rounded-lg bg-muted p-3 sm:grid-cols-3 sm:gap-0 sm:divide-x">
          <CustomerDetail icon={MapPinIcon} label="Address">
            {address || "—"}
          </CustomerDetail>
          <CustomerDetail icon={PhoneIcon} label="Phone">
            {customer.phones.join(", ") || "—"}
          </CustomerDetail>
          <CustomerDetail icon={MailIcon} label="Email">
            {customer.email || "—"}
          </CustomerDetail>
        </div>
      </div>
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[minmax(8rem,12rem)_1fr]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}

// The header chosen on the form, for an invoice made without a quotation (INVOICES.CREATE_DIRECT).
function DirectHeaderFields({ form, salesManagers }: { form: UseFormReturn<InvoiceValues>; salesManagers: SalesManager[] }) {
  const customers = useCustomers()
  const customerId = useWatch({ control: form.control, name: "customerId" })
  const customer = customers.data?.find((item) => item.id === customerId)
  const address = customer
    ? [customer.houseNumber, customer.street, customer.city, customer.district].filter(Boolean).join(", ")
    : ""
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="grid gap-4 sm:col-span-2 lg:grid-cols-[2fr_3fr]">
        <FormField
          control={form.control}
          name="customerId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                <UserIcon className="size-4 text-primary" />
                Customer
              </FormLabel>
              <FormControl>
                <CustomerPicker value={field.value} onChange={field.onChange} />
              </FormControl>
              <FormMessage />
              {customer?.isCommissioned && (
                <p className="flex items-center gap-1 text-sm font-medium text-destructive">
                  <TriangleAlertIcon className="size-4" />
                  Commissioned customer
                </p>
              )}
            </FormItem>
          )}
        />
        {customer && (
          <div className="grid gap-3 rounded-lg bg-muted p-3 sm:grid-cols-3 sm:gap-0 sm:divide-x">
            <CustomerDetail icon={MapPinIcon} label="Address">
              {address || "—"}
            </CustomerDetail>
            <CustomerDetail icon={PhoneIcon} label="Phone">
              {customer.phones.join(", ") || "—"}
            </CustomerDetail>
            <CustomerDetail icon={MailIcon} label="Email">
              {customer.email || "—"}
            </CustomerDetail>
          </div>
        )}
      </div>
      <FormField
        control={form.control}
        name="salesManagerId"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Sales manager</FormLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <FormControl>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Choose a sales manager" />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {salesManagers.map((manager) => (
                  <SelectItem key={manager.id} value={manager.id}>
                    {manager.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="paymentTerms"
        render={({ field }) => (
          <FormItem className="sm:col-start-1">
            <FormLabel>Payment terms</FormLabel>
            <Select value={field.value || "none"} onValueChange={(value) => field.onChange(value === "none" ? "" : value)}>
              <FormControl>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                <SelectItem value="none">Not set</SelectItem>
                {Object.entries(paymentTermsLabels).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="deliveryLocation"
        render={({ field }) => (
          <FormItem className="sm:col-span-2">
            <FormLabel>Delivery location</FormLabel>
            <FormControl>
              <Input placeholder="Optional" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  )
}

import { zodResolver } from "@hookform/resolvers/zod"
import { CheckIcon, SaveIcon, TriangleAlertIcon } from "lucide-react"
import { useMemo, useState, type BaseSyntheticEvent, type ReactNode } from "react"
import { useForm, useWatch, type UseFormReturn } from "react-hook-form"
import { useNavigate, useSearchParams } from "react-router-dom"
import { z } from "zod"
import { company } from "@/app/company"
import { useCan, useMe } from "@/app/auth"
import { useSettings } from "@/app/settings"
import { PageLoader } from "@/components/PageLoader"
import { NoAccessPage, QueryError, SetupNeeded } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, TopBarButton } from "@/components/TopBarButton"
import { RequiredMark } from "@/components/FormSection"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { newRequestKey } from "@/lib/http"
import { useCustomers } from "@/pages/Customers/api"
import type { DocumentAmounts } from "@/pages/MoneyDocuments/documentAmounts"
import { fillable, lineSchema, toItemInput } from "@/pages/MoneyDocuments/lineForm"
import { LinesEditor } from "@/pages/MoneyDocuments/LinesEditor"
import { fromCents, previewAmounts, toCents, vatRateFor } from "@/pages/MoneyDocuments/preview"
import { TotalsChangedDialog } from "@/pages/MoneyDocuments/TotalsChangedDialog"
import { useTotalsCheck } from "@/pages/MoneyDocuments/totalsCheck"
import { useQuotation } from "@/pages/MoneyDocuments/Quotations/api"
import { useProducts } from "@/pages/Products/api"
import { CustomerPicker } from "@/pages/Customers/CustomerPicker"
import { type Quotation, type QuotationItem, type SalesManager } from "@/pages/MoneyDocuments/Quotations/types"
import { useCreateDirectInvoice, useCreateInvoice, useInvoiceSalesManagers } from "./api"
import type { VatMethod } from "@/pages/MoneyDocuments/documentAmounts"
import {
  paymentDetailsLabels,
  paymentMethodLabels,
  type Invoice,
  type InvoiceFields,
  type NewDirectInvoice,
  type QuotationLine,
} from "./types"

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

const backCardClass = "absolute inset-x-0 top-0 h-14 overflow-hidden rounded-2xl shadow-md shadow-primary/20"
const backCardFadeClass = "h-full bg-linear-to-r from-transparent via-card/35 to-card/70"
const glassCardClass =
  "relative gap-0 overflow-hidden border-white/60 bg-card/75 py-0 shadow-2xl shadow-primary/15 inset-shadow-sm inset-shadow-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-card/70 dark:shadow-black/40 dark:inset-shadow-white/10"
const glassEdgeClass =
  "pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent"

const schema = z
  .object({
    customerId: z.string().min(1, "Choose a customer"),
    salesManagerId: z.string().min(1, "Choose a sales manager"),
    deliveryLocation: z.string().trim().max(500),
    // "" = not chosen yet.
    paymentMethod: z.enum(["", "cash", "credit", "cheque", "bankTransfer"]),
    paymentDetails: z.string().trim().max(200),
    dueDate: z.string().min(1, "Choose the due date"),
    notes: z.string().trim().max(2000),
    lines: z.array(lineSchema).min(1, "Add at least one product").max(200, "Up to 200 products"),
  })
  .refine((values) => values.paymentMethod !== "", { path: ["paymentMethod"], message: "Choose the payment method" })

type InvoiceValues = z.infer<typeof schema>
// The customer, sales manager and delivery location of an invoice made from a quotation. The server takes them from the
// quotation, so the form shows them read-only.
type Header = Pick<Quotation, "customerId" | "salesManagerId" | "salesManager" | "deliveryLocation"> & {
  customer: Pick<Quotation["customer"], "code" | "name" | "houseNumber" | "street" | "city" | "district" | "phones" | "email">
}
type DirectHeader = Omit<NewDirectInvoice, keyof InvoiceFields>
type SavedLine = Pick<QuotationItem, "productId" | "product" | "description" | "unitPrice" | "quantity" | "discountType" | "discountValue">

interface InvoiceFormProps {
  title: string
  submitLabel: string
  pending: boolean
  // null: an invoice without a quotation, whose header is picked on the form from salesManagers and the customers.
  header: Header | null
  salesManagers?: SalesManager[]
  // The quotation's prices and VAT, shown next to the lines and kept by the preview.
  quoted: { vatMethod: VatMethod; items: QuotationLine[] } | null
  lines: SavedLine[]
  // Set when editing a draft.
  invoice?: Invoice
  // Only an invoice without a quotation sends header. Rejects when the server refuses, so the totals check can run.
  onSubmit: (fields: InvoiceFields, header: DirectHeader) => Promise<unknown>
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
  const [requestKey] = useState(newRequestKey)
  const createInvoice = useCreateInvoice(requestKey)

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
      header={quotation.data}
      quoted={quotation.data}
      lines={quotation.data.items}
      onSubmit={(fields) =>
        createInvoice
          .mutateAsync({ quotationId: quotation.data.id, ...fields })
          .then((created) => navigate(`/invoices/${created.id}`, { replace: true }))
      }
    />
  )
}

function CreateDirect() {
  const navigate = useNavigate()
  const salesManagers = useInvoiceSalesManagers(true)
  const [requestKey] = useState(newRequestKey)
  const createInvoice = useCreateDirectInvoice(requestKey)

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
      header={null}
      salesManagers={salesManagers.data}
      quoted={null}
      lines={[]}
      onSubmit={(fields, header) =>
        createInvoice.mutateAsync({ ...header, ...fields }).then((created) => navigate(`/invoices/${created.id}`, { replace: true }))
      }
    />
  )
}

// Shared by the create and edit pages, laid out as the tax invoice PDF (InvoiceDocument.tsx).
export function InvoiceForm({
  title,
  submitLabel,
  pending,
  header,
  salesManagers = [],
  quoted,
  lines,
  invoice,
  onSubmit,
}: InvoiceFormProps) {
  const { data: me } = useMe()
  const { data: settings } = useSettings()
  const products = useProducts()
  const totalsCheck = useTotalsCheck<InvoiceValues>()
  const form = useForm<InvoiceValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      customerId: header?.customerId ?? "",
      // An invoice without a quotation starts with the signed-in user when they're one of the sales managers.
      salesManagerId: header?.salesManagerId ?? salesManagers.find((manager) => manager.id === me?.id)?.id ?? "",
      deliveryLocation: header?.deliveryLocation ?? "",
      paymentMethod: invoice?.paymentMethod ?? "",
      paymentDetails: invoice?.paymentDetails ?? "",
      // A new invoice is due today (company timezone, YYYY-MM-DD) unless changed.
      dueDate: invoice?.dueDate ?? new Date().toLocaleDateString("en-CA", { timeZone: settings?.timezone }),
      notes: invoice?.notes ?? "",
      lines: lines.map(toLine),
    },
  })
  const lineValues = useWatch({ control: form.control, name: "lines" })
  const [customerId, salesManagerId, paymentMethod] = useWatch({
    control: form.control,
    name: ["customerId", "salesManagerId", "paymentMethod"],
  })
  const productsById = useMemo(() => new Map(products.data?.map((product) => [product.id, product])), [products.data])

  // The required details, in the order the sheet asks for them; the first one missing is highlighted.
  const steps = [
    { label: "Customer", done: customerId !== "" },
    { label: "Sales manager", done: salesManagerId !== "" },
    { label: "Products", done: lineValues.length > 0 },
    { label: "Payment method", done: paymentMethod !== "" },
  ]

  const next = steps.find((step) => !step.done)?.label

  const hasErrors = Object.keys(form.formState.errors).length > 0

  // Set when the server's figures differed from the form's: nothing was saved, and a dialog shows them.
  const changed = totalsCheck.changed

  const saveDisabled = pending || (invoice !== undefined && !form.formState.isDirty)

  const quotedLine = (productId: string) => quoted?.items.find((line) => line.productId === productId)

  // The VAT rates the server will use (GP-ERP-Server docs/plans/document-amounts.md D8): a quoted product keeps the
  // quotation's rate; any other follows the quotation's method, or without a quotation the company's.
  const rateOf = (line: { productId: string }) => {
    if (!settings) return 0n
    const quotedRate = quotedLine(line.productId)?.taxRate
    if (quotedRate !== undefined) return toCents(quotedRate)
    const vatMethod = quoted?.vatMethod ?? settings.vatMethod
    return vatRateFor({ vatRate: settings.vatRate, vatMethod }, productsById.get(line.productId)?.vatRate)
  }

  const preview = settings ? previewAmounts(lineValues, rateOf) : null

  // Selects and the lines table can't take focus, so react-hook-form can't scroll to them: show the first error instead.
  const showFirstError = (_errors: unknown, event?: BaseSyntheticEvent) => {
    const formElement = event?.target as HTMLFormElement | undefined
    requestAnimationFrame(() => {
      const first = formElement?.querySelector<HTMLElement>('[aria-invalid="true"], [data-slot="form-message"], [role="alert"]')
      first?.scrollIntoView({ behavior: "smooth", block: "center" })
      first?.focus({ preventScroll: true })
    })
  }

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
    onSubmit(fields, {
      customerId: values.customerId,
      salesManagerId: values.salesManagerId,
      deliveryLocation: values.deliveryLocation || null,
    }).catch(totalsCheck.onSaveError(values, shown))
  }

  return (
    <Form {...form}>
      <TopBarActions>
        {/* The top bar is outside the <form>; the `form` attribute ties the button to it. */}
        <TopBarButton
          tone="main"
          type="submit"
          form="invoice-form"
          icon={SaveIcon}
          label={pending ? "Saving…" : submitLabel}
          disabled={saveDisabled}
        />
      </TopBarActions>
      <form id="invoice-form" onSubmit={form.handleSubmit(submit, showFirstError)} className="mx-auto max-w-6xl space-y-5">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <ol className="flex flex-wrap items-center gap-2 text-sm" aria-label="Required details">
            {steps.map((step, index) => (
              <li key={step.label} className="flex items-center gap-2">
                {index > 0 && <span className="h-px w-6 bg-border" aria-hidden />}
                <span
                  className={cn(
                    "flex size-5 items-center justify-center rounded-full text-xs font-semibold",
                    step.done
                      ? "bg-status-confirmed text-background"
                      : step.label === next
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {step.done ? <CheckIcon className="size-3" /> : index + 1}
                </span>
                <span className={cn(step.label === next ? "font-semibold" : !step.done && "text-muted-foreground")}>
                  {step.label}
                  <span className="sr-only">{step.done ? ", done" : ", to do"}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
        <InvoiceSheet form={form} header={header} salesManagers={salesManagers}>
          <LinesEditor
            preview={preview}
            productsById={productsById}
            savedImage={(productId) => lines.find((line) => line.productId === productId)?.product.imageUrl}
            quotedPrice={quoted ? (productId) => quotedLine(productId)?.unitPrice : undefined}
            shortStock="error"
            highlight={next === "Products"}
          />
        </InvoiceSheet>
        {/* Also in the top bar: here it's where someone filling the form from top to bottom ends up. */}
        <div className="flex flex-wrap items-center justify-end gap-3">
          {hasErrors && <p className="text-sm text-destructive">Fill in the fields marked in red above.</p>}
          <Button type="submit" variant="positive" disabled={saveDisabled}>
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
            const { values, figures } = changed
            totalsCheck.clear()
            save(values, figures.grandTotal, null)
          }}
        />
      )}
    </Form>
  )
}

// The company's details are the PDF's, written out here so this page doesn't load the PDF library.
function InvoiceSheet({
  form,
  header,
  salesManagers,
  children,
}: {
  form: UseFormReturn<InvoiceValues>
  header: Header | null
  salesManagers: SalesManager[]
  children: ReactNode
}) {
  const customers = useCustomers()
  const paymentMethod = useWatch({ control: form.control, name: "paymentMethod" })
  const detailsLabel = paymentMethod ? paymentDetailsLabels[paymentMethod] : undefined
  const customerId = useWatch({ control: form.control, name: "customerId" })

  // Only the cached row says whether the customer is commissioned.
  const cached = customers.data?.find((item) => item.id === customerId)

  const customer = cached ?? header?.customer

  const address = customer
    ? [customer.houseNumber, customer.street, customer.city, customer.district].filter(Boolean).join(", ")
    : ""

  return (
    <div className="relative pt-3">
      <div aria-hidden className={cn(backCardClass, "bg-primary")}>
        <div className={backCardFadeClass} />
      </div>
      <Card className={glassCardClass}>
        <div className={glassEdgeClass} />
        <div className="flex flex-col gap-6 p-5 text-sm sm:p-8">
          <img src="/invoice-logo.png" alt={company.name} className="w-56 sm:w-72" />
          <h2 className="text-center text-base font-semibold tracking-widest">DRAFT INVOICE</h2>
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <SheetRow label="Date of Invoice" boxed>
              <span className="text-muted-foreground">Set when finalized</span>
            </SheetRow>
            <SheetRow label="Tax Invoice No." boxed>
              <span className="text-muted-foreground">Given when saved</span>
            </SheetRow>
          </div>
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <div className="space-y-0.5 leading-relaxed rounded-md border border-foreground/60 p-3">
              <p className="mb-2 text-xs text-muted-foreground">Supplier’s TIN: {company.tin}</p>
              <p className="font-semibold">{company.legalName}</p>
              <p>{company.street}, {company.city}, {company.country}</p>
              <p>{company.phones}</p>
              <p>{company.email}</p>
            </div>
            {header ? (
              <div className="space-y-2 rounded-md border border-foreground/60 p-3">
                <p className="text-xs text-muted-foreground">Customer</p>
                <p className="font-semibold">{header.customer.name}</p>
                <CustomerContact customer={customer} commissioned={cached?.isCommissioned} address={address} />
              </div>
            ) : (
              <FormField
                control={form.control}
                name="customerId"
                render={({ field }) => (
                  // A click anywhere on the box opens the customer picker (its button keeps keyboard use).
                  <FormItem
                    className="cursor-pointer gap-2 rounded-md border border-foreground/60 bg-muted/40 p-3 transition-colors hover:bg-muted/70"
                    onClick={(event) => {
                      if (!(event.target as HTMLElement).closest("button, a")) event.currentTarget.querySelector("button")?.click()
                    }}
                  >
                    <FormLabel className="text-xs font-normal text-muted-foreground">
                      Customer
                      <RequiredMark />
                    </FormLabel>
                    <FormControl>
                      <CustomerPicker
                        ref={field.ref}
                        value={field.value}
                        onChange={field.onChange}
                        className={cn(fillable, customer && "h-auto py-1.5 font-semibold")}
                      />
                    </FormControl>
                    <FormMessage />
                    <CustomerContact customer={customer} commissioned={cached?.isCommissioned} address={address} />
                  </FormItem>
                )}
              />
            )}
          </div>
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <SheetRow label="Date of Delivery" required boxed>
              <FormField
                control={form.control}
                name="dueDate"
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <Input type="date" aria-label="Date of Delivery" className={fillable} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </SheetRow>
            <SheetRow label="Place of Supply" boxed>{company.placeOfSupply}</SheetRow>
          </div>
          <div className="space-y-3 rounded-md border border-foreground/60 p-3">
            <p className="font-medium">Additional Information</p>
            <div className="grid gap-x-10 gap-y-2 sm:grid-cols-2">
              <SheetRow label="Customer Code">
                <span className={cn(!customer && "text-muted-foreground")}>{customer?.code ?? "—"}</span>
              </SheetRow>
              <SheetRow label="Sales manager" required={!header}>
                {header ? (
                  header.salesManager.name
                ) : (
                  <FormField
                    control={form.control}
                    name="salesManagerId"
                    render={({ field }) => (
                      <FormItem>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger ref={field.ref} className={cn(fillable, "w-full")}>
                              <SelectValue placeholder="Choose" />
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
                )}
              </SheetRow>
              {/* The payment details sit right under the method they belong to. */}
              <div className="space-y-2">
                <SheetRow label="Mode of Payment" required>
                  <FormField
                    control={form.control}
                    name="paymentMethod"
                    render={({ field }) => (
                      <FormItem>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger ref={field.ref} className={cn(fillable, "w-full")}>
                              <SelectValue placeholder="Choose" />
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
                </SheetRow>
                {detailsLabel && (
                  <SheetRow label={detailsLabel}>
                    <FormField
                      control={form.control}
                      name="paymentDetails"
                      render={({ field }) => (
                        <FormItem>
                          <FormControl>
                            <Input
                              aria-label={detailsLabel}
                              className={fillable}
                              placeholder={paymentMethod === "cheque" ? "e.g. 123456 - ABC Bank" : "Optional"}
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </SheetRow>
                )}
              </div>
              <SheetRow label="Delivery location" top={!header}>
                {header ? (
                  <span className="whitespace-pre-line">{header.deliveryLocation ?? "—"}</span>
                ) : (
                  <FormField
                    control={form.control}
                    name="deliveryLocation"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <Textarea
                            aria-label="Delivery location"
                            rows={2}
                            className={fillable}
                            placeholder="Site or address"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
              </SheetRow>
            </div>
          </div>
          {children}
          <FormField
            control={form.control}
            name="notes"
            render={({ field }) => (
              <FormItem className="border-t pt-6">
                <FormLabel>Notes</FormLabel>
                <FormControl>
                  <Input className={fillable} placeholder="Only the team sees these" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </Card>
    </div>
  )
}

// One "Label: value" line of the sheet, as the PDF prints them. boxed: in its own bordered cell, as the PDF's top rows.
function SheetRow({
  label,
  required,
  top,
  boxed,
  children,
}: {
  label: string
  required?: boolean
  top?: boolean
  boxed?: boolean
  children: ReactNode
}) {
  return (
    <div className={cn("grid grid-cols-[9rem_1fr] gap-3", top ? "items-start" : "items-center", boxed && "rounded-md border border-foreground/60 p-3 py-2")}>
      <span className={cn("text-muted-foreground", top && "pt-2")}>
        {label}
        {required && <RequiredMark />}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

// The customer's warning and contact details, under the name or the picker.
function CustomerContact({
  customer,
  commissioned,
  address,
}: {
  customer: Header["customer"] | undefined
  commissioned: boolean | undefined
  address: string
}) {
  if (!customer) return null

  return (
    <div className="space-y-0.5 leading-relaxed">
      {commissioned && (
        <p className="flex items-center gap-1.5 font-medium text-destructive">
          <TriangleAlertIcon className="size-4" />
          Commissioned customer
        </p>
      )}
      <p>{address || <span className="text-muted-foreground">No address</span>}</p>
      <p>{customer.phones.join(" / ") || <span className="text-muted-foreground">No phone</span>}</p>
      {customer.email && <p>{customer.email}</p>}
    </div>
  )
}

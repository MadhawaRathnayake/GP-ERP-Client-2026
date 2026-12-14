import { zodResolver } from "@hookform/resolvers/zod"
import { CheckIcon, MailIcon, MapPinIcon, PhoneIcon, SaveIcon, TriangleAlertIcon, UserIcon, type LucideIcon } from "lucide-react"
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
import { RequiredMark } from "@/components/FormSection"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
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
type Header = Pick<Quotation, "customerId" | "salesManagerId" | "salesManager" | "deliveryLocation"> & { customer: Pick<Quotation["customer"], "code" | "name" | "houseNumber" | "street" | "city" | "district" | "phones" | "email"> }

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
  // header: what the form holds for it; only an invoice made without a quotation sends it. Rejects when the server
  // refuses, so the form can show the server's figures when they differ from its own.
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
      onSubmit={(fields, header) =>
        createInvoice.mutateAsync({ ...header, ...fields }).then((created) => navigate(`/invoices/${created.id}`))
      }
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
    onSubmit(fields, {
      customerId: values.customerId,
      salesManagerId: values.salesManagerId,
      deliveryLocation: values.deliveryLocation || null,
    }).catch(totalsCheck.onSaveError(values, shown))
  }

  // The required details, in the order the sheet asks for them; the first one missing is highlighted (as on the
  // quotation form). Shown only on an invoice without a quotation, where they are filled in on the form.
  const [customerId, salesManagerId, paymentMethod] = useWatch({
    control: form.control,
    name: ["customerId", "salesManagerId", "paymentMethod"],
  })
  const steps = [
    { label: "Customer", done: customerId !== "" },
    { label: "Sales manager", done: salesManagerId !== "" },
    { label: "Products", done: lineValues.length > 0 },
    { label: "Payment method", done: paymentMethod !== "" },
  ]
  const next = steps.find((step) => !step.done)?.label

  // Set when the server's figures differed from the form's: nothing was saved, and a dialog shows them.
  const changed = totalsCheck.changed
  const saveDisabled = pending || (invoice !== undefined && !form.formState.isDirty)
  const linesEditor = (
    <LinesEditor
      preview={preview}
      productsById={productsById}
      savedImage={(productId) => savedItems.find((item) => item.productId === productId)?.product.imageUrl}
      quotedPrice={quotationLines.length > 0 ? quotationPrice : undefined}
      shortStock="error"
      highlight={source.kind === "direct" && next === "Products"}
    />
  )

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
      <form id="invoice-form" onSubmit={form.handleSubmit(submit, showFirstError)} className={cn("space-y-4", source.kind === "direct" && "mx-auto max-w-6xl space-y-5")}>
        {source.kind === "direct" ? (
          <>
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
            <DirectInvoiceSheet form={form} salesManagers={source.salesManagers}>
              {linesEditor}
            </DirectInvoiceSheet>
          </>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle>{title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">{header && <HeaderDetails header={header} />}</CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Payment</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <PaymentFields form={form} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Products</CardTitle>
              </CardHeader>
              <CardContent>{linesEditor}</CardContent>
            </Card>
          </>
        )}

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

// The header as copied from the quotation: shown, not edited.
function HeaderDetails({ header }: { header: Header }) {
  const { customer } = header
  const address = [customer.houseNumber, customer.street, customer.city, customer.district].filter(Boolean).join(", ")
  const rows: [string, ReactNode][] = [
    ["Sales manager", header.salesManager.name],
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

// How the invoice is paid and when it's due.
function PaymentFields({ form }: { form: UseFormReturn<InvoiceValues> }) {
  const paymentMethod = useWatch({ control: form.control, name: "paymentMethod" })
  const detailsLabel = paymentMethod ? paymentDetailsLabels[paymentMethod] : undefined
  return (
    <>
      <FormField
        control={form.control}
        name="paymentMethod"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Payment method</FormLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <FormControl>
                <SelectTrigger ref={field.ref} className="w-full">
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
                <Input
                  placeholder={paymentMethod === "cheque" ? "e.g. 123456 - ABC Bank" : "Optional"}
                  {...field}
                />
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
              <Input placeholder="Only the team sees these" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  )
}

// An invoice made without a quotation (INVOICES.CREATE_DIRECT): the form is laid out as the tax invoice PDF
// (InvoiceDocument.tsx), so the user fills in the document itself. The company's details are the PDF's, written out
// here so this page doesn't load the PDF library.
function DirectInvoiceSheet({
  form,
  salesManagers,
  children,
}: {
  form: UseFormReturn<InvoiceValues>
  salesManagers: SalesManager[]
  children: ReactNode
}) {
  const customers = useCustomers()
  const paymentMethod = useWatch({ control: form.control, name: "paymentMethod" })
  const detailsLabel = paymentMethod ? paymentDetailsLabels[paymentMethod] : undefined
  const customerId = useWatch({ control: form.control, name: "customerId" })
  const customer = customers.data?.find((item) => item.id === customerId)
  const address = customer
    ? [customer.houseNumber, customer.street, customer.city, customer.district].filter(Boolean).join(", ")
    : ""

  return (
    <Card className="gap-0 overflow-hidden py-0 shadow-card">
      <div className="h-1.5 bg-primary" />
      <div className="flex flex-col gap-6 p-5 text-sm sm:p-8">
        <img src="/invoice-logo.png" alt="Gunda Power" className="w-56 sm:w-72" />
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
            <p className="mb-2 text-xs text-muted-foreground">Supplier’s TIN: 101171507</p>
            <p className="font-semibold">Gunda Power (Pvt) Ltd</p>
            <p>No.184, Buthgamuwa Road, Rajagiriya, Sri Lanka</p>
            <p>0112 805 005 / 0761 399 060 / 0761 399 063</p>
            <p>info@gundapower.com</p>
          </div>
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
                {customer && (
                  <div className="space-y-0.5 leading-relaxed">
                    {customer.isCommissioned && (
                      <p className="flex items-center gap-1.5 font-medium text-destructive">
                        <TriangleAlertIcon className="size-4" />
                        Commissioned customer
                      </p>
                    )}
                    <p>{address || <span className="text-muted-foreground">No address</span>}</p>
                    <p>{customer.phones.join(" / ") || <span className="text-muted-foreground">No phone</span>}</p>
                    {customer.email && <p>{customer.email}</p>}
                  </div>
                )}
              </FormItem>
            )}
          />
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
          <SheetRow label="Place of Supply" boxed>Buthgamuwa Road, Mahaniyara Junction</SheetRow>
        </div>

        <div className="space-y-3 rounded-md border border-foreground/60 p-3">
          <p className="font-medium">Additional Information</p>
          <div className="grid gap-x-10 gap-y-2 sm:grid-cols-2">
            <SheetRow label="Customer Code">
              <span className={cn(!customer && "text-muted-foreground")}>{customer?.code ?? "—"}</span>
            </SheetRow>
            <SheetRow label="Sales manager" required>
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
            <SheetRow label="Delivery location" top>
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

// One labelled detail in the panel next to the customer.
function CustomerDetail({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-2 sm:px-4 sm:first:pl-1">
      <Icon className="mt-0.5 size-4 shrink-0 text-primary" />
      <div className="min-w-0 space-y-1">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs break-words text-muted-foreground">{children}</p>
      </div>
    </div>
  )
}

import { zodResolver } from "@hookform/resolvers/zod"
import { CheckIcon, PackageIcon, PlusIcon, SaveIcon, TriangleAlertIcon, XIcon, type LucideIcon } from "lucide-react"
import { useMemo, useState, type ReactNode } from "react"
import { useFieldArray, useForm, useWatch } from "react-hook-form"
import { useNavigate } from "react-router-dom"
import { z } from "zod"

import { useMe } from "@/app/auth"
import { useFormat, useSettings } from "@/app/settings"
import { RequiredMark } from "@/components/FormSection"
import { PageLoader } from "@/components/PageLoader"
import { QueryError, SetupNeeded } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, TopBarButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { useCustomers } from "@/pages/Customers/api"
import { useProducts } from "@/pages/Products/api"
import { warrantyLabel, type ProductRow } from "@/pages/Products/types"

import { useCreateQuotation, useSalesManagers } from "./api"
import { lineAmounts, lineSchema } from "./lines"
import { ProductPickerDialog, ProductThumbnail } from "@/pages/Products/ProductPicker"
import { CustomerPicker } from "@/pages/Customers/CustomerPicker"
import { hasSpecialPrice, paymentTermsLabels, type NewQuotation, type Quotation, type SalesManager } from "./types"

const schema = z
  .object({
    customerId: z.string().min(1, "Choose a customer"),
    salesManagerId: z.string().min(1, "Choose a sales manager"),
    quotationDate: z.string().min(1, "Date is required"),
    // Form only: the "Valid until" date is asked for, and saved, only when this is ticked.
    expires: z.boolean(),
    validUntil: z.string(),
    notes: z.string().trim().max(2000),
    terms: z.string().trim().max(5000),
    // "" = not set.
    paymentTerms: z.enum(["", "cashOnDelivery", "advancePayment"]),
    deliveryLocation: z.string().trim().max(500),
    isPreOrdered: z.boolean(),
    lines: z.array(lineSchema).min(1, "Add at least one product").max(200, "Up to 200 products"),
  })
  .refine((values) => !values.expires || values.validUntil !== "", { path: ["validUntil"], message: "Choose the date" })
  // Dates are YYYY-MM-DD, so they compare as text.
  .refine((values) => !values.expires || values.validUntil >= values.quotationDate, {
    path: ["validUntil"],
    message: "Can't be before the date",
  })

type QuotationValues = z.infer<typeof schema>

interface QuotationFormProps {
  title: string
  submitLabel: string
  // The top bar's back button.
  back: { to: string; label: string }
  pending: boolean
  // The users the sales manager dropdown offers.
  salesManagers: SalesManager[]
  // Edit passes the saved quotation; create starts empty.
  quotation?: Quotation
  onSubmit: (quotation: NewQuotation) => void
}

export function CreateQuotationPage() {
  const navigate = useNavigate()
  const createQuotation = useCreateQuotation()
  const salesManagers = useSalesManagers()

  return (
    <div className="space-y-4">
      {/* Once the form shows, it puts its own back and save buttons in the top bar. */}
      {!(salesManagers.isSuccess && salesManagers.data.length > 0) && (
        <TopBarActions>
          <BackButton to="/quotations" label="Quotations" />
        </TopBarActions>
      )}
      {salesManagers.isPending ? (
        <PageLoader />
      ) : salesManagers.isError ? (
        <QueryError error={salesManagers.error} />
      ) : salesManagers.data.length === 0 ? (
        <SetupNeeded blocks="create a quotation" list="Sales manager on quotations" />
      ) : (
        <QuotationForm
          title="New quotation"
          submitLabel="Create"
          back={{ to: "/quotations", label: "Quotations" }}
          pending={createQuotation.isPending}
          salesManagers={salesManagers.data}
          onSubmit={(quotation) =>
            createQuotation.mutate(quotation, { onSuccess: (created) => navigate(`/quotations/${created.id}`) })
          }
        />
      )}
    </div>
  )
}

// Shared by the create and edit pages. The form is the quotation sheet itself, filled in as the user goes.
export function QuotationForm({ title, submitLabel, back, pending, salesManagers, quotation, onSubmit }: QuotationFormProps) {
  const format = useFormat()
  const { data: me } = useMe()
  const { data: settings } = useSettings()
  const customers = useCustomers()
  const products = useProducts()
  const [pickerOpen, setPickerOpen] = useState(false)
  const vatRate = settings?.vatRate ?? 0

  const form = useForm<QuotationValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      customerId: quotation?.customerId ?? "",
      // A new quotation starts with the signed-in user when they're one of the sales managers.
      salesManagerId: quotation?.salesManagerId ?? salesManagers.find((manager) => manager.id === me?.id)?.id ?? "",
      // Not on the form: a new quotation is dated today in the company's timezone (YYYY-MM-DD), and an edit keeps the
      // saved date. Still a form value, because "Valid until" can't be before it.
      quotationDate: quotation?.quotationDate ?? new Date().toLocaleDateString("en-CA", { timeZone: settings?.timezone }),
      expires: Boolean(quotation?.validUntil),
      validUntil: quotation?.validUntil ?? "",
      notes: quotation?.notes ?? "",
      terms: quotation?.terms ?? "",
      // Not set by default: the customer's payment is settled on the invoice, not when they ask for a quotation.
      paymentTerms: quotation?.paymentTerms ?? "",
      deliveryLocation: quotation?.deliveryLocation ?? "",
      isPreOrdered: quotation?.isPreOrdered ?? false,
      lines:
        quotation?.items.map((item) => ({
          productId: item.productId,
          sku: item.product.sku,
          description: item.description,
          price: item.listPrice ?? item.unitPrice,
          quantity: String(item.quantity),
          specialPrice: hasSpecialPrice(item) ? String(item.unitPrice) : "",
          discount: item.discountType === "none" ? "" : String(item.discountValue),
          discountType: item.discountType === "fixed" ? "fixed" : "percentage",
        })) ?? [],
    },
  })
  const lines = useFieldArray({ control: form.control, name: "lines" })
  const lineValues = useWatch({ control: form.control, name: "lines" })
  const customerId = useWatch({ control: form.control, name: "customerId" })

  const managerOptions = [
    ...salesManagers,
    ...(quotation && !salesManagers.some((manager) => manager.id === quotation.salesManagerId) ? [quotation.salesManager] : []),
  ]
  const customer = customers.data?.find((item) => item.id === customerId)
  const address = customer
    ? [customer.houseNumber, customer.street, customer.city, customer.district].filter(Boolean).join(", ")
    : ""
  // Display only: each line shows its product's details. A saved line's product may have left the list, so its
  // description and image fall back to what the quotation returned.
  const productsById = useMemo(() => new Map(products.data?.map((product) => [product.id, product])), [products.data])
  const lineProduct = (productId: string): LineProduct => {
    const product = productsById.get(productId)
    const saved = quotation?.items.find((item) => item.productId === productId)?.product
    return {
      description: product?.description ?? saved?.description ?? "",
      imageUrl: product?.imageUrl ?? saved?.imageUrl ?? null,
      manufacturer: product?.manufacturer,
      warrantyMonths: product?.warrantyMonths,
      countryOfOrigin: product?.countryOfOrigin,
    }
  }
  const amounts = lineValues.map((line) => lineAmounts(line, vatRate))
  const sum = (pick: (line: ReturnType<typeof lineAmounts>) => number) => amounts.reduce((total, line) => total + pick(line), 0)
  const totals: [string, number][] = [
    ["Subtotal", sum((line) => line.subtotal)],
    // "|| 0" keeps a zero discount from showing as -0.00.
    ["Discount", -sum((line) => line.discount) || 0],
    [`VAT (${vatRate}%)`, sum((line) => line.tax)],
  ]
  const linesError = form.formState.errors.lines?.message ?? form.formState.errors.lines?.root?.message

  // A product appears once; change its quantity instead of adding it again.
  const addProduct = (product: ProductRow) => {
    if (lineValues.some((line) => line.productId === product.id)) return
    lines.append({
      productId: product.id,
      sku: product.sku,
      description: product.title,
      price: product.price,
      quantity: "1",
      specialPrice: "",
      discount: "",
      discountType: "percentage",
    })
  }

  // Blank optional fields are saved as null. A blank or zero discount is no discount.
  const submit = (values: QuotationValues) => {
    // Selling more than is available is only allowed as a pre-order.
    const short = values.lines.some((line) => {
      const available = productsById.get(line.productId)?.stockAvailable
      return available !== undefined && available < Number(line.quantity)
    })
    if (short && !values.isPreOrdered) {
      form.setError(
        "isPreOrdered",
        { message: "A product hasn't enough stock: tick Pre-order, or lower its quantity" },
        { shouldFocus: true },
      )
      return
    }
    onSubmit({
      customerId: values.customerId,
      salesManagerId: values.salesManagerId,
      quotationDate: values.quotationDate,
      validUntil: values.expires ? values.validUntil : null,
      notes: values.notes || null,
      terms: values.terms || null,
      paymentTerms: values.paymentTerms || null,
      deliveryLocation: values.deliveryLocation || null,
      isPreOrdered: values.isPreOrdered,
      items: values.lines.map((line) => {
        const discountValue = Number(line.discount) || 0
        return {
          productId: line.productId,
          description: line.description,
          quantity: Number(line.quantity),
          unitPrice: line.specialPrice === "" ? line.price : Number(line.specialPrice),
          discountType: discountValue === 0 ? "none" : line.discountType,
          discountValue,
        }
      }),
    })
  }

  // The required details, in the order the form asks for them; the first one missing is highlighted.
  const salesManagerId = useWatch({ control: form.control, name: "salesManagerId" })
  const steps = [
    { label: "Customer", done: customerId !== "" },
    { label: "Sales manager", done: salesManagerId !== "" },
    { label: "Products", done: lines.fields.length > 0 },
  ]
  const next = steps.find((step) => !step.done)?.label

  // The optional details show only once added (or when an edited quotation already has them).
  const [shown, setShown] = useState<Set<Extra>>(
    () =>
      new Set(
        (Object.keys(extras) as Extra[]).filter((key) =>
          key === "validUntil" ? Boolean(quotation?.validUntil) : Boolean(quotation?.[key]),
        ),
      ),
  )
  const addExtra = (key: Extra) => {
    setShown((current) => new Set(current).add(key))
    if (key === "validUntil") form.setValue("expires", true, { shouldDirty: true })
  }
  // Removing one clears it, so nothing hidden is saved.
  const removeExtra = (key: Extra) => {
    setShown((current) => {
      const nextShown = new Set(current)
      nextShown.delete(key)
      return nextShown
    })
    if (key === "validUntil") {
      form.setValue("expires", false, { shouldDirty: true })
      form.setValue("validUntil", "", { shouldDirty: true })
    } else form.setValue(key, "", { shouldDirty: true })
  }

  const saveDisabled = pending || (quotation !== undefined && !form.formState.isDirty)

  return (
    <Form {...form}>
      <TopBarActions>
        <BackButton to={back.to} label={back.label} />
        {/* The top bar is outside the <form>; the `form` attribute ties the button to it. */}
        <TopBarButton
          tone="main"
          type="submit"
          form="quotation-form"
          icon={SaveIcon}
          label={pending ? "Saving…" : submitLabel}
          disabled={saveDisabled}
        />
      </TopBarActions>

      <form id="quotation-form" onSubmit={form.handleSubmit(submit)} className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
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
          <FormField
            control={form.control}
            name="isPreOrdered"
            render={({ field }) => (
              <FormItem className="gap-1">
                <div className="flex items-center gap-2.5 rounded-xl border bg-card px-3 py-2.5 shadow-xs">
                  <FormControl>
                    <Checkbox
                      ref={field.ref}
                      checked={field.value}
                      onCheckedChange={(checked) => field.onChange(checked === true)}
                    />
                  </FormControl>
                  <FormLabel className="font-medium">Pre-order</FormLabel>
                </div>
                <FormMessage className="max-w-64" />
              </FormItem>
            )}
          />
        </div>

        {/* Laid out like the printed quotation, so it reads as the document being made. */}
        <Card className="gap-0 overflow-hidden py-0 shadow-card">
          <div className="h-1.5 bg-primary" />
          <div className="flex flex-col gap-7 p-5 text-sm sm:p-8">
            <div className="flex flex-col gap-6 sm:flex-row sm:justify-between">
              <div className="space-y-4">
                <img src="/document-logo.png" alt="Gunda Power" className="w-48 sm:w-56" />
                <address className="text-xs leading-relaxed not-italic text-muted-foreground">
                  184, Buthgamuwa Road
                  <br />
                  Rajagiriya, Sri Lanka
                  <br />
                  0112 805 005 / 0761 399 060
                </address>
              </div>
              <div className="w-full sm:w-80">
                <h2 className="mb-3 text-base font-semibold tracking-widest">QUOTATION</h2>
                <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
                  <dt className="text-muted-foreground">Quotation No</dt>
                  <dd className={cn("text-right", !quotation && "text-muted-foreground")}>
                    {quotation?.quotationNumber ?? "Given when saved"}
                  </dd>
                  <dt className="text-muted-foreground">Date</dt>
                  <dd className="text-right">{format.date(form.getValues("quotationDate"))}</dd>
                  <dt className="text-muted-foreground">
                    Sales manager
                    <RequiredMark />
                  </dt>
                  <dd>
                    <FormField
                      control={form.control}
                      name="salesManagerId"
                      render={({ field }) => (
                        <FormItem>
                          <Select value={field.value} onValueChange={field.onChange}>
                            <FormControl>
                              <SelectTrigger
                                ref={field.ref}
                                className={cn(fillable, "w-full", next === "Sales manager" && "ring-3 ring-primary/30")}
                              >
                                <SelectValue placeholder="Choose" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {managerOptions.map((manager) => (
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
                  </dd>
                  <dt className="text-muted-foreground">Payment terms</dt>
                  <dd>
                    <FormField
                      control={form.control}
                      name="paymentTerms"
                      render={({ field }) => (
                        <FormItem>
                          {/* Radix Select can't have an empty-value item, so "Not set" is "none" here and "" in the form. */}
                          <Select value={field.value || "none"} onValueChange={(value) => field.onChange(value === "none" ? "" : value)}>
                            <FormControl>
                              <SelectTrigger className={cn(fillable, "w-full")}>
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
                        </FormItem>
                      )}
                    />
                  </dd>
                  {shown.has("validUntil") && (
                    <>
                      <dt className="text-muted-foreground">Valid until</dt>
                      <dd className="flex items-start gap-1">
                        <FormField
                          control={form.control}
                          name="validUntil"
                          render={({ field }) => (
                            <FormItem className="flex-1">
                              <FormControl>
                                <Input type="date" aria-label="Valid until" className={fillable} {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <RemoveExtra label="Valid until" onClick={() => removeExtra("validUntil")} />
                      </dd>
                    </>
                  )}
                  <dt className="text-muted-foreground">Customer code</dt>
                  <dd className={cn("text-right", !customer && "text-muted-foreground")}>{customer?.code ?? "—"}</dd>
                </dl>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">Bill To</p>
              <FormField
                control={form.control}
                name="customerId"
                render={({ field }) => (
                  <FormItem
                    className={cn(
                      "max-w-md gap-3 rounded-lg p-4",
                      customer ? "border-[1.5px] border-foreground/70" : "border-[1.5px] border-dashed border-primary/50 bg-primary/5",
                    )}
                  >
                    {!customer && (
                      <FormLabel className="font-semibold">
                        Customer
                        <RequiredMark />
                      </FormLabel>
                    )}
                    <FormControl>
                      <CustomerPicker
                        ref={field.ref}
                        value={field.value}
                        onChange={field.onChange}
                        saved={quotation?.customer}
                        className={cn(fillable, customer && "h-auto py-1.5 text-base font-semibold")}
                      />
                    </FormControl>
                    <FormMessage />
                    {customer && (
                      <div className="space-y-0.5 text-sm leading-relaxed">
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

            <div>
              {lines.fields.length === 0 ? (
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className={cn(
                    "flex w-full flex-col items-center gap-2 rounded-xl border-[1.5px] border-dashed border-primary/50 bg-primary/5 px-5 py-10 text-center transition-colors hover:bg-primary/10",
                    next === "Products" && "ring-3 ring-primary/20",
                  )}
                >
                  <span className="flex items-center gap-2 text-base font-semibold">
                    <PackageIcon className="size-5 text-primary" />
                    Add the products
                    <RequiredMark />
                  </span>
                  <span className="text-muted-foreground">Search by name or SKU. You'll see the price and the stock before you add one.</span>
                  <span className="mt-1 inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-4 font-medium text-primary-foreground">
                    <PlusIcon className="size-4" />
                    Add products
                  </span>
                </button>
              ) : (
                <div className="overflow-x-auto">
                  <Table className="min-w-[52rem]">
                    <TableHeader className="bg-muted/50">
                      <TableRow>
                        <TableHead className="w-10 text-center">#</TableHead>
                        <TableHead>Item description</TableHead>
                        <TableHead className="text-center">Image</TableHead>
                        <TableHead>Qty</TableHead>
                        <TableHead className="text-right">Unit price</TableHead>
                        <TableHead>Special price</TableHead>
                        <TableHead>Discount</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                        <TableHead />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {lines.fields.map((line, index) => {
                        const product = lineProduct(line.productId)
                        const available = productsById.get(line.productId)?.stockAvailable
                        const short = available !== undefined && available < (Number(lineValues[index]?.quantity) || 0)
                        return (
                          <TableRow key={line.id} className="align-top [&>td]:py-3">
                            <TableCell className="pt-5 text-center text-muted-foreground">{index + 1}</TableCell>
                            <TableCell className="max-w-72 whitespace-normal">
                              <p className="font-medium">{line.description}</p>
                              <p className="font-mono text-xs text-muted-foreground">{line.sku}</p>
                            </TableCell>
                            <TableCell>
                              <span className="flex justify-center">
                                <ProductThumbnail src={product.imageUrl} alt={line.description} />
                              </span>
                            </TableCell>
                            <TableCell>
                              <FormField
                                control={form.control}
                                name={`lines.${index}.quantity`}
                                render={({ field }) => (
                                  <FormItem className="w-20">
                                    <FormControl>
                                      <Input className={cn(fillable, "w-full text-right")} inputMode="numeric" aria-label="Quantity" {...field} />
                                    </FormControl>
                                    {available !== undefined && (
                                      <p className={cn("text-right text-xs", short ? "font-medium text-chart-3" : "text-muted-foreground")}>
                                        {available.toLocaleString()} available
                                      </p>
                                    )}
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            </TableCell>
                            <TableCell
                              className={cn(
                                "pt-5 text-right tabular-nums",
                                lineValues[index]?.specialPrice && "text-muted-foreground line-through",
                              )}
                            >
                              {format.money(line.price)}
                            </TableCell>
                            <TableCell>
                              {/* Left blank, the unit price is used; typing one replaces it on this quotation. */}
                              <FormField
                                control={form.control}
                                name={`lines.${index}.specialPrice`}
                                render={({ field }) => (
                                  <FormItem>
                                    <FormControl>
                                      {/* Whole amounts only: the form keeps the digits, the box shows them with commas. */}
                                      <Input
                                        className={cn(fillable, "w-24 text-right")}
                                        inputMode="numeric"
                                        placeholder="—"
                                        aria-label="Special price"
                                        {...field}
                                        value={field.value && Number(field.value).toLocaleString("en-US")}
                                        onChange={(event) => field.onChange(event.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, ""))}
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            </TableCell>
                            <TableCell>
                              <div className="flex gap-1">
                                <FormField
                                  control={form.control}
                                  name={`lines.${index}.discount`}
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormControl>
                                        <Input className={cn(fillable, "w-20 text-right")} inputMode="decimal" placeholder="0" aria-label="Discount" {...field} />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                                <FormField
                                  control={form.control}
                                  name={`lines.${index}.discountType`}
                                  render={({ field }) => (
                                    <FormItem>
                                      <Select
                                        value={field.value}
                                        onValueChange={(value) => {
                                          field.onChange(value)
                                          void form.trigger(`lines.${index}.discount`)
                                        }}
                                      >
                                        <FormControl>
                                          <SelectTrigger className={fillable} aria-label="Discount type">
                                            <SelectValue />
                                          </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                          <SelectItem value="percentage">%</SelectItem>
                                          <SelectItem value="fixed">Amount</SelectItem>
                                        </SelectContent>
                                      </Select>
                                    </FormItem>
                                  )}
                                />
                              </div>
                            </TableCell>
                            <TableCell className="pt-5 text-right font-medium tabular-nums">
                              {amounts[index] && format.money(amounts[index].total)}
                            </TableCell>
                            <TableCell className="pt-3.5">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="text-muted-foreground hover:text-destructive"
                                aria-label={`Remove ${line.sku}`}
                                onClick={() => lines.remove(index)}
                              >
                                <XIcon />
                              </Button>
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                  <Button type="button" variant="outline" className="mt-3 border-dashed" onClick={() => setPickerOpen(true)}>
                    <PlusIcon />
                    Add products
                  </Button>
                </div>
              )}
              {linesError && <p className="mt-2 text-sm text-destructive">{linesError}</p>}
              {/* A preview; the saved quotation's totals come from the server. */}
              <dl className="mt-4 ml-auto grid w-full max-w-xs grid-cols-[1fr_auto] gap-x-8 gap-y-1.5 text-right text-sm">
                {totals.map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{label}</dt>
                    <dd className="tabular-nums">{format.money(value)}</dd>
                  </div>
                ))}
                <dt className="border-t pt-2 font-semibold uppercase">Total</dt>
                <dd className="border-t pt-2 font-semibold tabular-nums">{format.money(sum((line) => line.total))}</dd>
              </dl>
            </div>

            {(shown.has("deliveryLocation") || shown.has("terms") || shown.has("notes")) && (
              <div className="grid gap-4 border-t pt-6 sm:grid-cols-2">
                {(["deliveryLocation", "terms", "notes"] as const)
                  .filter((key) => shown.has(key))
                  .map((key) => (
                    <FormField
                      key={key}
                      control={form.control}
                      name={key}
                      render={({ field }) => (
                        <FormItem className={cn(key !== "deliveryLocation" && "sm:col-span-2")}>
                          <div className="flex items-center justify-between">
                            <FormLabel>{extras[key].label}</FormLabel>
                            <RemoveExtra label={extras[key].label} onClick={() => removeExtra(key)} />
                          </div>
                          <FormControl>
                            {key === "deliveryLocation" ? (
                              <Input className={fillable} placeholder={extras[key].hint} {...field} />
                            ) : (
                              <Textarea className={fillable} rows={3} placeholder={extras[key].hint} {...field} />
                            )}
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  ))}
              </div>
            )}

            {shown.size < Object.keys(extras).length && (
              <div className="flex flex-wrap items-center gap-2 border-t pt-5">
                <span className="mr-1 text-sm text-muted-foreground">Add more:</span>
                {(Object.keys(extras) as Extra[])
                  .filter((key) => !shown.has(key))
                  .map((key) => (
                    <Button key={key} type="button" variant="outline" size="sm" className="rounded-full border-dashed" onClick={() => addExtra(key)}>
                      <PlusIcon />
                      {extras[key].label}
                    </Button>
                  ))}
              </div>
            )}
          </div>
          <ProductPickerDialog
            open={pickerOpen}
            onOpenChange={setPickerOpen}
            addedIds={lineValues.map((line) => line.productId)}
            onAdd={addProduct}
          />
        </Card>

        {/* Also in the top bar: here it's where someone filling the form from top to bottom ends up. */}
        <div className="flex flex-wrap items-center justify-end gap-3">
          <Button type="submit" variant="positive" size="lg" disabled={saveDisabled}>
            <SaveIcon />
            {pending ? "Saving…" : submitLabel === "Create" ? "Create quotation" : submitLabel}
          </Button>
        </div>
      </form>
    </Form>
  )
}

// The look of every value the user fills in or changes, so those places stand out on the sheet.
const fillable = "border-primary/30 bg-primary/5 dark:bg-primary/10"

// The details a quotation may have besides the required ones, each added from "Add more".
const extras = {
  validUntil: { label: "Valid until", hint: "" },
  deliveryLocation: { label: "Delivery location", hint: "Site or address" },
  terms: { label: "Terms", hint: "Printed on the quotation" },
  notes: { label: "Notes", hint: "Only the team sees these" },
}
type Extra = keyof typeof extras

function RemoveExtra({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs text-muted-foreground" aria-label={`Remove ${label}`} onClick={onClick}>
      Remove
    </Button>
  )
}

// One labelled detail in the panel next to the customer dropdown. Also on the invoice form.
export function CustomerDetail({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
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

// What a line shows about its product besides the SKU and title. Unknown details (the product left the list) are
// undefined and show as "—".
export interface LineProduct {
  description: string
  imageUrl: string | null
  manufacturer?: string | null
  warrantyMonths?: number
  countryOfOrigin?: string | null
}

// The read-only product cells at the start of a line. Also on the invoice form.
export function TableLineProduct({ sku, title, product }: { sku: string; title: string; product: LineProduct }) {
  return (
    <>
      <TableCell className="font-medium">{sku}</TableCell>
      <TableCell className="max-w-48 whitespace-normal">{title}</TableCell>
      <TableCell className="max-w-48 whitespace-normal text-muted-foreground">{product.description || "—"}</TableCell>
      <TableCell>
        <ProductThumbnail src={product.imageUrl} alt={title} />
      </TableCell>
      <TableCell className="max-w-40 whitespace-normal">{product.manufacturer || "—"}</TableCell>
      <TableCell>{product.warrantyMonths === undefined ? "—" : warrantyLabel(product.warrantyMonths)}</TableCell>
      <TableCell>{product.countryOfOrigin || "—"}</TableCell>
    </>
  )
}

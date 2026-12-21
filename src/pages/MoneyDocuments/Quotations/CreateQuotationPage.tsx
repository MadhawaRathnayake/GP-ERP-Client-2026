import { zodResolver } from "@hookform/resolvers/zod"
import { CheckIcon, PlusIcon, SaveIcon, TriangleAlertIcon } from "lucide-react"
import { useMemo, useState, type ReactNode } from "react"
import { useForm, useWatch } from "react-hook-form"
import { useNavigate, useSearchParams } from "react-router-dom"
import { z } from "zod"
import { company } from "@/app/company"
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
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { newRequestKey } from "@/lib/http"
import { CustomerPicker } from "@/pages/Customers/CustomerPicker"
import { useCustomers } from "@/pages/Customers/api"
import { fillable, lineSchema, toItemInput } from "@/pages/MoneyDocuments/lineForm"
import { LinesEditor } from "@/pages/MoneyDocuments/LinesEditor"
import { fromCents, previewAmounts, vatRateFor } from "@/pages/MoneyDocuments/preview"
import { TotalsChangedDialog } from "@/pages/MoneyDocuments/TotalsChangedDialog"
import { useTotalsCheck } from "@/pages/MoneyDocuments/totalsCheck"
import type { DocumentAmounts } from "@/pages/MoneyDocuments/documentAmounts"
import { useProducts } from "@/pages/Products/api"
import { useCreateQuotation, useQuotation, useSalesManagers } from "./api"
import { hasSpecialPrice, type NewQuotation, type Quotation, type SalesManager } from "./types"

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
    quotationDate: z.string().min(1, "Date is required"),
    expires: z.boolean(),
    validUntil: z.string(),
    notes: z.string().trim().max(2000),
    terms: z.string().trim().max(5000),
    deliveryLocation: z.string().trim().max(500),
    isPreOrdered: z.boolean(),
    lines: z.array(lineSchema).min(1, "Add at least one product").max(200, "Up to 200 products"),
  })
  .refine((values) => !values.expires || values.validUntil !== "", { path: ["validUntil"], message: "Choose the date" })
  .refine((values) => !values.expires || values.validUntil >= values.quotationDate, {
    path: ["validUntil"],
    message: "Can't be before the date",
  })

// The details a quotation may have besides the required ones, each added from "Add more".
const extras = {
  validUntil: { label: "Valid until", hint: "" },
  deliveryLocation: { label: "Delivery location", hint: "Site or address" },
  terms: { label: "Terms", hint: "Printed on the quotation" },
  notes: { label: "Notes", hint: "Only the team sees these" },
}

type QuotationValues = z.infer<typeof schema>
type Extra = keyof typeof extras

interface QuotationFormProps {
  title: string
  submitLabel: string
  back: { to: string; label: string }
  pending: boolean
  salesManagers: SalesManager[]
  quotation?: Quotation
  // A saved quotation whose details fill a new one ("Copy as new"); never with `quotation`.
  copyOf?: Quotation
  onSubmit: (quotation: NewQuotation) => Promise<unknown>
}

const DAY_MS = 24 * 60 * 60 * 1000

export function CreateQuotationPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [requestKey] = useState(newRequestKey)
  const createQuotation = useCreateQuotation(requestKey)
  const salesManagers = useSalesManagers()

  const copyFrom = searchParams.get("copyFrom")

  const form = (copyOf?: Quotation) => (
    <QuotationForm
      title={copyOf ? `New quotation from ${copyOf.quotationNumber}` : "New quotation"}
      submitLabel="Create"
      back={copyOf ? { to: `/quotations/${copyOf.id}`, label: copyOf.quotationNumber } : { to: "/quotations", label: "Quotations" }}
      pending={createQuotation.isPending}
      salesManagers={salesManagers.data ?? []}
      copyOf={copyOf}
      onSubmit={(quotation) =>
        createQuotation.mutateAsync(quotation).then((created) => navigate(`/quotations/${created.id}`, { replace: true }))
      }
    />
  )

  return (
    <div className="space-y-4">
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
      ) : copyFrom ? (
        <CopiedQuotation id={copyFrom} form={form} />
      ) : (
        form()
      )}
    </div>
  )
}

// Loads the quotation being copied, then the form filled from it.
function CopiedQuotation({ id, form }: { id: string; form: (copyOf: Quotation) => ReactNode }) {
  const quotation = useQuotation(id)

  if (quotation.isPending) return <PageLoader />

  if (quotation.isError) return <QueryError error={quotation.error} />

  return form(quotation.data)
}

// Shared by the create and edit pages. The form is the quotation sheet itself, filled in as the user goes.
export function QuotationForm({ title, submitLabel, back, pending, salesManagers, quotation, copyOf, onSubmit }: QuotationFormProps) {
  const format = useFormat()
  const { data: me } = useMe()
  const { data: settings } = useSettings()
  const customers = useCustomers()
  const products = useProducts()
  const totalsCheck = useTotalsCheck<QuotationValues>()
  const today = new Date().toLocaleDateString("en-CA", { timeZone: settings?.timezone })
  // A copy takes only what can still be sold to: a deleted customer, sales manager or product is left out (and said so
  // below), and a line is priced at the product's price today unless it had a special price.
  const [copy] = useState(() => {
    if (!copyOf) return undefined
    const days = copyOf.validUntil ? Math.round((Date.parse(copyOf.validUntil) - Date.parse(copyOf.quotationDate)) / DAY_MS) : null
    const items = copyOf.items.filter((item) => products.data?.some((product) => product.id === item.productId && !product.isDeleted))
    return {
      customerId: customers.data?.some((item) => item.id === copyOf.customerId && !item.isDeleted) ? copyOf.customerId : "",
      salesManagerId: salesManagers.some((manager) => manager.id === copyOf.salesManagerId) ? copyOf.salesManagerId : undefined,
      // The same validity as the copied one, counted from today.
      validUntil: days === null ? "" : new Date(Date.parse(today) + days * DAY_MS).toISOString().slice(0, 10),
      items,
      dropped: copyOf.items.filter((item) => !items.includes(item)).map((item) => item.product.sku),
    }
  })
  const source = quotation ?? copyOf
  const form = useForm<QuotationValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      customerId: copy ? copy.customerId : (quotation?.customerId ?? ""),
      // A new quotation starts with the signed-in user when they're one of the sales managers.
      salesManagerId:
        quotation?.salesManagerId ?? copy?.salesManagerId ?? salesManagers.find((manager) => manager.id === me?.id)?.id ?? "",
      // Not on the form: a new quotation is dated today in the company's timezone (YYYY-MM-DD), and an edit keeps the
      // saved date. Still a form value, because "Valid until" can't be before it.
      quotationDate: quotation?.quotationDate ?? today,
      expires: Boolean(source?.validUntil),
      validUntil: copy ? copy.validUntil : (quotation?.validUntil ?? ""),
      notes: source?.notes ?? "",
      terms: source?.terms ?? "",
      deliveryLocation: source?.deliveryLocation ?? "",
      isPreOrdered: source?.isPreOrdered ?? false,
      lines:
        (copy?.items ?? quotation?.items)?.map((item) => ({
          productId: item.productId,
          sku: item.product.sku,
          description: item.description,
          price: copy ? (products.data?.find((product) => product.id === item.productId)?.price ?? item.unitPrice) : (item.listPrice ?? item.unitPrice),
          quantity: String(item.quantity),
          specialPrice: hasSpecialPrice(item) ? String(item.unitPrice) : "",
          discount: item.discountType === "none" ? "" : String(item.discountValue),
          discountType: item.discountType === "fixed" ? "fixed" : "percentage",
        })) ?? [],
    },
  })
  const lineValues = useWatch({ control: form.control, name: "lines" })
  const customerId = useWatch({ control: form.control, name: "customerId" })
  const salesManagerId = useWatch({ control: form.control, name: "salesManagerId" })
  const productsById = useMemo(() => new Map(products.data?.map((product) => [product.id, product])), [products.data])
  // The optional details show only once added (or when an edited quotation already has them).
  const [visibleExtras, setVisibleExtras] = useState<Set<Extra>>(
    () =>
      new Set(
        (Object.keys(extras) as Extra[]).filter((key) =>
          key === "validUntil" ? Boolean(source?.validUntil) : Boolean(source?.[key]),
        ),
      ),
  )

  const managerOptions = [
    ...salesManagers,
    ...(quotation && !salesManagers.some((manager) => manager.id === quotation.salesManagerId) ? [quotation.salesManager] : []),
  ]

  const customer = customers.data?.find((item) => item.id === customerId)

  const address = customer
    ? [customer.houseNumber, customer.street, customer.city, customer.district].filter(Boolean).join(", ")
    : ""

  // The required details, in the order the form asks for them; the first one missing is highlighted.
  const steps = [
    { label: "Customer", done: customerId !== "" },
    { label: "Sales manager", done: salesManagerId !== "" },
    { label: "Products", done: lineValues.length > 0 },
  ]

  const next = steps.find((step) => !step.done)?.label

  // Set when the server's figures differed from the form's: nothing was saved, and a dialog shows them.
  const changed = totalsCheck.changed

  const saveDisabled = pending || (quotation !== undefined && !form.formState.isDirty)

  const rateOf = (line: { productId: string }) => (settings ? vatRateFor(settings, productsById.get(line.productId)?.vatRate) : 0n)

  const preview = settings ? previewAmounts(lineValues, rateOf) : null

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
    const shown = settings ? previewAmounts(values.lines, rateOf) : null
    save(values, shown ? fromCents(shown.grandTotal) : undefined, shown)
  }

  // expectedGrandTotal: the total the user saw (`shown`). The server saves only if its own is the same, to the cent.
  const save = (values: QuotationValues, expectedGrandTotal: number | undefined, shown: DocumentAmounts | null) => {
    onSubmit({
      customerId: values.customerId,
      salesManagerId: values.salesManagerId,
      quotationDate: values.quotationDate,
      validUntil: values.expires ? values.validUntil : null,
      notes: values.notes || null,
      terms: values.terms || null,
      deliveryLocation: values.deliveryLocation || null,
      isPreOrdered: values.isPreOrdered,
      items: values.lines.map(toItemInput),
      expectedGrandTotal,
    }).catch(totalsCheck.onSaveError(values, shown))
  }

  const addExtra = (key: Extra) => {
    setVisibleExtras((current) => new Set(current).add(key))
    if (key === "validUntil") form.setValue("expires", true, { shouldDirty: true })
  }

  // Removing one clears it, so nothing hidden is saved.
  const removeExtra = (key: Extra) => {
    setVisibleExtras((current) => {
      const nextShown = new Set(current)
      nextShown.delete(key)
      return nextShown
    })
    if (key === "validUntil") {
      form.setValue("expires", false, { shouldDirty: true })
      form.setValue("validUntil", "", { shouldDirty: true })
    } else form.setValue(key, "", { shouldDirty: true })
  }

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
            {copy && (copy.customerId === "" || copy.dropped.length > 0) && (
              <p className="flex items-center gap-1.5 text-sm font-medium text-destructive">
                <TriangleAlertIcon className="size-4 shrink-0" />
                {[
                  copy.customerId === "" && "The customer was deleted: choose one.",
                  copy.dropped.length > 0 && `Left out, as they were deleted: ${copy.dropped.join(", ")}.`,
                ]
                  .filter(Boolean)
                  .join(" ")}
              </p>
            )}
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
        <div className="relative pt-3">
          <div aria-hidden className={cn(backCardClass, "bg-primary")}>
            <div className={backCardFadeClass} />
          </div>
          <Card className={glassCardClass}>
            <div className={glassEdgeClass} />
            <div className="flex flex-col gap-7 p-5 text-sm sm:p-8">
              <div className="flex flex-col gap-6 sm:flex-row sm:justify-between">
                <div className="space-y-4">
                  <img src="/document-logo.png" alt={company.name} className="w-48 sm:w-56" />
                  <address className="text-xs leading-relaxed not-italic text-muted-foreground">
                    {company.street}
                    <br />
                    {company.city}, {company.country}
                    <br />
                    {company.phones}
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
                    {visibleExtras.has("validUntil") && (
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
              <LinesEditor
                preview={preview}
                productsById={productsById}
                savedImage={(productId) => source?.items.find((item) => item.productId === productId)?.product.imageUrl}
                shortStock="warning"
                wholeSpecialPrice
                highlight={next === "Products"}
              />
              {(visibleExtras.has("deliveryLocation") || visibleExtras.has("terms") || visibleExtras.has("notes")) && (
                <div className="grid gap-4 border-t pt-6 sm:grid-cols-2">
                  {(["deliveryLocation", "terms", "notes"] as const)
                    .filter((key) => visibleExtras.has(key))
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
              {visibleExtras.size < Object.keys(extras).length && (
                <div className="flex flex-wrap items-center gap-2 border-t pt-5">
                  <span className="mr-1 text-sm text-muted-foreground">Add more:</span>
                  {(Object.keys(extras) as Extra[])
                    .filter((key) => !visibleExtras.has(key))
                    .map((key) => (
                      <Button key={key} type="button" variant="outline" size="sm" className="rounded-full border-dashed" onClick={() => addExtra(key)}>
                        <PlusIcon />
                        {extras[key].label}
                      </Button>
                    ))}
                </div>
              )}
            </div>
          </Card>
        </div>
        {/* Also in the top bar: here it's where someone filling the form from top to bottom ends up. */}
        <div className="flex flex-wrap items-center justify-end gap-3">
          <Button type="submit" variant="positive" size="lg" disabled={saveDisabled}>
            <SaveIcon />
            {pending ? "Saving…" : submitLabel === "Create" ? "Create quotation" : submitLabel}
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

function RemoveExtra({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs text-muted-foreground" aria-label={`Remove ${label}`} onClick={onClick}>
      Remove
    </Button>
  )
}

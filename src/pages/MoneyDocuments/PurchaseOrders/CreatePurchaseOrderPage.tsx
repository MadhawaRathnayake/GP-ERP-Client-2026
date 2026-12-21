import { zodResolver } from "@hookform/resolvers/zod"
import { CheckIcon, PlusIcon, SaveIcon, XIcon } from "lucide-react"
import { useMemo, useState, type ReactNode } from "react"
import { useFieldArray, useForm, useWatch } from "react-hook-form"
import { useNavigate, useSearchParams } from "react-router-dom"
import { z } from "zod"
import { company } from "@/app/company"
import { useCan } from "@/app/auth"
import { useFormat, useSettings } from "@/app/settings"
import { PageLoader } from "@/components/PageLoader"
import { NoAccessPage, QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { RequiredMark } from "@/components/FormSection"
import { BackButton, TopBarButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { useAddressCountry } from "@/app/countries"
import { cn } from "@/lib/utils"
import { newRequestKey } from "@/lib/http"
import { useWarehouses } from "@/pages/Admin/api"
import { useInternalRequisition } from "@/pages/InternalRequisitions/api"
import type { InternalRequisition } from "@/pages/InternalRequisitions/types"
import { useProducts } from "@/pages/Products/api"
import { fillable, lineAmounts, optionalAmount, plainAmount, withCommas } from "@/pages/MoneyDocuments/lineForm"
import { ProductThumbnail } from "@/pages/Products/ProductPicker"
import { useSuppliers } from "@/pages/Suppliers/api"
import { SupplierPicker } from "@/pages/Suppliers/SupplierPicker"
import { useCreatePurchaseOrder } from "./api"
import { deliverTo, type PurchaseOrder, type PurchaseOrderFields } from "./types"

// The preview sums of lines.ts, with the unit price typed on the line.
const amountsOf = (line: Pick<LineValues, "quantity" | "unitPrice" | "discount" | "discountType">, vatRate: number) =>
  lineAmounts({ ...line, price: Number(line.unitPrice) || 0, specialPrice: "" }, vatRate)
const backCardClass = "absolute inset-x-0 top-0 h-14 overflow-hidden rounded-2xl shadow-md shadow-primary/20"
const backCardFadeClass = "h-full bg-linear-to-r from-transparent via-card/35 to-card/70"
const glassCardClass =
  "relative gap-0 overflow-hidden border-white/60 bg-card/75 py-0 shadow-2xl shadow-primary/15 inset-shadow-sm inset-shadow-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-card/70 dark:shadow-black/40 dark:inset-shadow-white/10"
const glassEdgeClass =
  "pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent"

const schema = z.object({
  supplierId: z.string().min(1, "Choose a supplier"),
  purchaseOrderDate: z.string().min(1, "Choose the date"),
  comments: z.string().trim().max(2000),
  remarks: z.string().trim().max(2000),
  lines: z
    .array(
      z
        .object({
          productId: z.string(),
          sku: z.string(),
          title: z.string(),
          // Number fields are typed as text and converted on submit.
          quantity: z.string().regex(/^[1-9]\d{0,5}$/, "Whole number, 1 or more"),
          unitPrice: optionalAmount.refine((value) => Number(value) > 0, "Enter the price"),
          discount: optionalAmount,
          discountType: z.enum(["percentage", "fixed"]),
        })
        .superRefine((line, ctx) => {
          if (line.discountType === "percentage" && Number(line.discount) > 100) {
            ctx.addIssue({ code: "custom", path: ["discount"], message: "Up to 100%" })
          } else if (line.discountType === "fixed") {
            const { subtotal, discount } = amountsOf(line, 0)
            if (discount > subtotal) ctx.addIssue({ code: "custom", path: ["discount"], message: "More than the line" })
          }
        }),
    )
    .min(1, "Keep at least one product")
    .max(200, "Up to 200 products"),
})

type PurchaseOrderValues = z.infer<typeof schema>
type LineValues = PurchaseOrderValues["lines"][number]

interface PurchaseOrderFormProps {
  title: string
  submitLabel: string
  pending: boolean
  // Its lines are where a new PO starts, and removed ones can be added back. Edit passes it when the user may view IRs.
  requisition?: InternalRequisition
  // Edit passes the saved PO; create starts from the IR.
  order?: PurchaseOrder
  // Shown above the submit button, e.g. that saving approves the IR.
  note?: ReactNode
  onSubmit: (fields: PurchaseOrderFields) => Promise<unknown>
}

export function CreatePurchaseOrderPage() {
  const can = useCan()
  const [searchParams] = useSearchParams()

  const requisitionId = searchParams.get("internalRequisitionId")

  return (
    <div className="space-y-4">
      <TopBarActions>
        <BackButton to={requisitionId ? `/internal-requisitions/${requisitionId}` : "/purchase-orders"} label={requisitionId ? "Internal requisition" : "Purchase orders"} />
      </TopBarActions>
      {!requisitionId ? (
        <p className="text-sm text-muted-foreground">
          A purchase order is made from a local internal requisition: open it and choose "Approve & create purchase order".
        </p>
      ) : can("INTERNAL_REQUISITIONS.VIEW") ? (
        <CreateFromRequisition requisitionId={requisitionId} />
      ) : (
        <NoAccessPage />
      )}
    </div>
  )
}

function CreateFromRequisition({ requisitionId }: { requisitionId: string }) {
  const can = useCan()
  const navigate = useNavigate()
  const requisition = useInternalRequisition(requisitionId)
  const [requestKey] = useState(newRequestKey)
  const createOrder = useCreatePurchaseOrder(requestKey)

  if (requisition.isPending) return <PageLoader />

  if (requisition.isError) return <QueryError error={requisition.error} />

  const { status, isInternational, purchaseOrder, internalRequisitionNumber: number } = requisition.data

  // The server refuses the others too; say why instead of showing a form that can't be saved.
  const problem = isInternational
    ? `${number} is international, so it has no purchase order: its printed IR is the document.`
    : purchaseOrder
      ? `${number} already has purchase order ${purchaseOrder.purchaseOrderNumber}.`
      : status !== "pending" && status !== "approved"
        ? `Only a pending or approved internal requisition can be ordered; ${number} isn't.`
        : status === "pending" && !can("INTERNAL_REQUISITIONS.APPROVE")
          ? `${number} is waiting for approval, and saving its purchase order approves it, which you don't have permission to do.`
          : null

  if (problem) return <p className="text-sm text-muted-foreground">{problem}</p>

  const approves = status === "pending"

  return (
    <PurchaseOrderForm
      title={`Create purchase order for ${number}`}
      submitLabel={approves ? "Approve IR & create purchase order" : "Create purchase order"}
      note={approves && `Saving approves ${number} and creates its purchase order. Nothing is saved before that.`}
      pending={createOrder.isPending}
      requisition={requisition.data}
      onSubmit={(fields) =>
        createOrder.mutateAsync({ internalRequisitionId: requisition.data.id, ...fields }).then((created) => navigate(`/purchase-orders/${created.id}`, { replace: true }))
      }
    />
  )
}

// Shared by the create and edit pages, laid out like the printed PO. The lines are the IR's products: change the
// quantity, price and discount, or remove some; other products can't be added. "Created by" isn't asked: it's who saves it.
export function PurchaseOrderForm({ title, submitLabel, pending, requisition, order, note, onSubmit }: PurchaseOrderFormProps) {
  const format = useFormat()
  const { data: settings } = useSettings()
  const addressCountry = useAddressCountry()
  const suppliers = useSuppliers()
  const products = useProducts()
  const warehouses = useWarehouses()
  const vatRate = settings?.vatRate ?? 0
  const requisitionLine = (item: InternalRequisition["items"][number]): LineValues => ({
    productId: item.productId,
    sku: item.product.sku,
    title: item.product.title,
    quantity: String(item.quantity),
    unitPrice: "",
    discount: "",
    discountType: "percentage",
  })
  const form = useForm<PurchaseOrderValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      supplierId: order?.supplierId ?? requisition?.supplierId ?? "",
      // A new PO is dated today (company timezone, YYYY-MM-DD) unless changed.
      purchaseOrderDate: order?.purchaseOrderDate ?? new Date().toLocaleDateString("en-CA", { timeZone: settings?.timezone }),
      comments: order?.comments ?? "",
      remarks: order?.remarks ?? "",
      lines: order
        ? order.items.map((item) => ({
            productId: item.productId,
            sku: item.product.sku,
            title: item.product.title,
            quantity: String(item.quantity),
            unitPrice: String(item.unitPrice),
            discount: item.discountType === "none" ? "" : String(item.discountValue),
            discountType: item.discountType === "fixed" ? "fixed" : "percentage",
          }))
        : (requisition?.items.map(requisitionLine) ?? []),
    },
  })
  const lines = useFieldArray({ control: form.control, name: "lines" })
  const lineValues = useWatch({ control: form.control, name: "lines" })
  const supplierId = useWatch({ control: form.control, name: "supplierId" })
  const productsById = useMemo(() => new Map(products.data?.map((product) => [product.id, product])), [products.data])

  // A saved PO keeps its supplier even after it's deleted, so offer it too.
  const savedSupplier = order?.supplier ?? requisition?.supplier

  const supplier = suppliers.data?.find((item) => item.id === supplierId)

  const removed = (requisition?.items ?? []).filter((item) => !lineValues.some((line) => line.productId === item.productId))

  const amounts = lineValues.map((line) => amountsOf(line, vatRate))

  const sum = (pick: (line: (typeof amounts)[number]) => number) => amounts.reduce((total, line) => total + pick(line), 0)

  const totals: [string, number][] = [
    ["Subtotal", sum((line) => line.subtotal)],
    ["Discount", -sum((line) => line.discount)],
    [`VAT (${vatRate}%)`, sum((line) => line.tax)],
  ]

  const linesError = form.formState.errors.lines?.message ?? form.formState.errors.lines?.root?.message

  // The required details, in the order the form asks for them; the first one missing is highlighted.
  const steps = [
    { label: "Supplier", done: supplierId !== "" },
    { label: "Prices", done: lineValues.length > 0 && lineValues.every((line) => Number(line.unitPrice) > 0) },
  ]

  const next = steps.find((step) => !step.done)?.label

  const saveDisabled = pending || (order !== undefined && !form.formState.isDirty)

  // Each line shows the product's stock as it is now. A saved line's product may have left the list, so its image falls
  // back to what the PO or IR returned.
  const lineProduct = (productId: string) => {
    const product = productsById.get(productId)
    const saved = order?.items.find((item) => item.productId === productId) ?? requisition?.items.find((item) => item.productId === productId)
    return { imageUrl: product?.imageUrl ?? saved?.product.imageUrl ?? null, available: product?.stockAvailable, onHand: product?.stockOnHand ?? [] }
  }

  const warehouseName = (id: number) => warehouses.data?.find((warehouse) => warehouse.id === id)?.name ?? "…"

  // A refusal is already shown by the mutation's toast.
  const submit = (values: PurchaseOrderValues) =>
    onSubmit({
      supplierId: values.supplierId,
      purchaseOrderDate: values.purchaseOrderDate,
      comments: values.comments || null,
      remarks: values.remarks || null,
      items: values.lines.map((line) => {
        const discountValue = Number(line.discount) || 0
        return {
          productId: line.productId,
          quantity: Number(line.quantity),
          unitPrice: Number(line.unitPrice),
          discountType: discountValue === 0 ? "none" : line.discountType,
          discountValue,
        }
      }),
    }).catch(() => undefined)

  return (
    <Form {...form}>
      <TopBarActions>
        {/* The top bar is outside the <form>; the `form` attribute ties the button to it. */}
        <TopBarButton tone="main" type="submit" form="purchase-order-form" icon={SaveIcon} label={pending ? "Saving…" : submitLabel} disabled={saveDisabled} />
      </TopBarActions>
      <form id="purchase-order-form" onSubmit={form.handleSubmit(submit)} className="mx-auto max-w-6xl space-y-5">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <ol className="flex flex-wrap items-center gap-2 text-sm" aria-label="Required details">
            {steps.map((step, index) => (
              <li key={step.label} className="flex items-center gap-2">
                {index > 0 && <span className="h-px w-6 bg-border" aria-hidden />}
                <span
                  className={cn(
                    "flex size-5 items-center justify-center rounded-full text-xs font-semibold",
                    step.done ? "bg-status-confirmed text-background" : step.label === next ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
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
        <div className="relative pt-3">
          <div aria-hidden className={cn(backCardClass, "bg-primary")}>
            <div className={backCardFadeClass} />
          </div>
          <Card className={glassCardClass}>
            <div className={glassEdgeClass} />
            <div className="flex flex-col gap-7 p-5 text-sm sm:p-8">
              {/* Letterhead: the logo and company on the left, the order's details on the right. */}
              <div className="flex flex-col gap-6 sm:flex-row sm:justify-between">
                <div className="space-y-4">
                  <img src="/document-logo.png" alt={company.name} className="w-48 sm:w-56" />
                  <address className="text-xs leading-relaxed not-italic text-muted-foreground">
                    {company.purchasingLetterhead.map((line) => (
                      <span key={line} className="block">
                        {line}
                      </span>
                    ))}
                  </address>
                </div>
                <div className="w-full sm:w-80">
                  <h2 className="mb-3 text-base font-semibold tracking-widest">PURCHASE ORDER</h2>
                  <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
                    <dt className="text-muted-foreground">
                      Date
                      <RequiredMark />
                    </dt>
                    <dd>
                      <FormField
                        control={form.control}
                        name="purchaseOrderDate"
                        render={({ field }) => (
                          <FormItem>
                            <FormControl>
                              <Input type="date" aria-label="Date" className={fillable} {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </dd>
                    <dt className="text-muted-foreground">PO No.</dt>
                    <dd className={cn("text-right", !order && "text-muted-foreground")}>{order?.purchaseOrderNumber ?? "Given when saved"}</dd>
                    <dt className="text-muted-foreground">IR No.</dt>
                    <dd className="text-right">{requisition?.internalRequisitionNumber ?? order?.internalRequisition?.internalRequisitionNumber ?? "—"}</dd>
                    <dt className="text-muted-foreground">Supplier Code</dt>
                    <dd className={cn("text-right", !supplier && "text-muted-foreground")}>{supplier?.code ?? "—"}</dd>
                  </dl>
                </div>
              </div>
              {/* Supplier on the left, Deliver To on the right, as on the printed PO. */}
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="supplierId"
                  render={({ field }) => (
                    <FormItem
                      className={cn(
                        "gap-3 rounded-lg p-4",
                        supplier ? "border-[1.5px] border-foreground/70" : "border-[1.5px] border-dashed border-primary/50 bg-primary/5",
                      )}
                    >
                      <FormLabel className="font-semibold">
                        Supplier
                        <RequiredMark />
                      </FormLabel>
                      <FormControl>
                        <SupplierPicker
                          ref={field.ref}
                          value={field.value}
                          onChange={field.onChange}
                          saved={savedSupplier}
                          className={cn(fillable, supplier && "h-auto py-1.5 text-base font-semibold")}
                        />
                      </FormControl>
                      <FormMessage />
                      {supplier && (
                        <div className="space-y-0.5 text-sm leading-relaxed">
                          <p>{[supplier.city, addressCountry(supplier.country)].filter(Boolean).join(", ") || <span className="text-muted-foreground">No address</span>}</p>
                          {supplier.email && <p>{supplier.email}</p>}
                          <p>{supplier.phones.join(" / ") || <span className="text-muted-foreground">No phone</span>}</p>
                        </div>
                      )}
                    </FormItem>
                  )}
                />
                <div className="space-y-1 rounded-lg border-[1.5px] border-foreground/70 p-4 leading-relaxed">
                  <p className="font-semibold">Deliver To</p>
                  {deliverTo.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </div>
              </div>
              <div>
                <div className="overflow-x-auto">
                  <Table className="min-w-[56rem]">
                    <TableHeader className="bg-muted/50">
                      <TableRow>
                        <TableHead className="w-10 text-center">#</TableHead>
                        <TableHead>Item description</TableHead>
                        <TableHead className="text-center">Image</TableHead>
                        <TableHead className="text-right">Available qty</TableHead>
                        <TableHead>Qty</TableHead>
                        <TableHead>Unit price</TableHead>
                        <TableHead>Discount</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                        <TableHead />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {lines.fields.map((line, index) => {
                        const product = lineProduct(line.productId)
                        const irQuantity = requisition?.items.find((item) => item.productId === line.productId)?.quantity
                        return (
                          <TableRow key={line.id} className="align-top [&>td]:py-3">
                            <TableCell className="pt-5 text-center text-muted-foreground">{index + 1}</TableCell>
                            <TableCell className="max-w-64 pt-4 whitespace-normal">
                              <p className="font-medium">{line.title}</p>
                              <p className="font-mono text-xs text-muted-foreground">{line.sku}</p>
                            </TableCell>
                            <TableCell>
                              <span className="flex justify-center">
                                <ProductThumbnail src={product.imageUrl} alt={line.title} />
                              </span>
                            </TableCell>
                            <TableCell className="pt-5 text-right tabular-nums">
                              <p>{product.available ?? "—"}</p>
                              {product.onHand.map((level) => (
                                <p key={level.warehouseId} className="text-xs text-muted-foreground">
                                  {warehouseName(level.warehouseId)} {level.onHand}
                                </p>
                              ))}
                            </TableCell>
                            <TableCell>
                              <FormField
                                control={form.control}
                                name={`lines.${index}.quantity`}
                                render={({ field }) => (
                                  <FormItem className="w-24">
                                    <FormControl>
                                      <Input
                                        className={cn(fillable, "w-full text-right")}
                                        inputMode="numeric"
                                        aria-label="Qty"
                                        {...field}
                                        onFocus={(event) => event.currentTarget.select()}
                                        onChange={(event) => field.onChange(event.target.value.replace(/\D/g, ""))}
                                      />
                                    </FormControl>
                                    <FormMessage />
                                    {irQuantity !== undefined && <p className="text-right text-xs text-muted-foreground">IR: {irQuantity}</p>}
                                  </FormItem>
                                )}
                              />
                            </TableCell>
                            <TableCell>
                              <FormField
                                control={form.control}
                                name={`lines.${index}.unitPrice`}
                                render={({ field }) => (
                                  <FormItem className="w-32">
                                    <FormControl>
                                      <Input className={cn(fillable, "w-full text-right")} inputMode="decimal" placeholder="0.00"
                                        aria-label="Unit price"
                                        {...field}
                                        // The form keeps the plain amount; the box shows it with commas.
                                        value={withCommas(field.value)}
                                        onChange={(event) => field.onChange(plainAmount(event.target.value))}
                                        onFocus={(event) => event.currentTarget.select()}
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
                                    <FormItem className="w-24">
                                      <FormControl>
                                        <Input className={cn(fillable, "w-full text-right")} inputMode="decimal" placeholder="0"
                                          aria-label="Discount"
                                          {...field}
                                          value={withCommas(field.value)}
                                          onChange={(event) => field.onChange(plainAmount(event.target.value))}
                                          onFocus={(event) => event.currentTarget.select()}
                                        />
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
                                          <SelectTrigger aria-label="Discount type">
                                            <SelectValue />
                                          </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                          <SelectItem value="percentage">%</SelectItem>
                                          <SelectItem value="fixed">Rs.</SelectItem>
                                        </SelectContent>
                                      </Select>
                                    </FormItem>
                                  )}
                                />
                              </div>
                            </TableCell>
                            <TableCell className="pt-5 text-right tabular-nums">{amounts[index] && format.money(amounts[index].total)}</TableCell>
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
                </div>
                {linesError && (
                  <p role="alert" className="mt-2 text-sm text-destructive">
                    {linesError}
                  </p>
                )}
                {/* Only the IR's own products can come back; a PO adds nothing else. */}
                {removed.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border-[1.5px] border-dashed border-primary/50 bg-primary/5 px-4 py-3">
                    <span className="text-muted-foreground">Removed from the IR&apos;s products:</span>
                    {removed.map((item) => (
                      <Button key={item.productId} type="button" variant="outline" size="sm" onClick={() => lines.append(requisitionLine(item))}>
                        <PlusIcon />
                        {item.product.sku}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
              {/* Comments (printed) on the left, the preview totals on the right, as on the printed PO. */}
              <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
                <FormField
                  control={form.control}
                  name="comments"
                  render={({ field }) => (
                    <FormItem className="w-full max-w-md">
                      <FormLabel className="font-semibold">Comments or special instructions</FormLabel>
                      <FormControl>
                        <Textarea rows={3} maxLength={2000} placeholder="e.g. Deliver before 10 a.m." className={fillable} {...field} />
                      </FormControl>
                      <p className="text-xs text-muted-foreground">Printed on the purchase order.</p>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <dl className="grid w-full max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-2 text-right">
                  {totals.map(([label, value]) => (
                    <div key={label} className="contents">
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd className="tabular-nums">{format.money(value)}</dd>
                    </div>
                  ))}
                  <dt className="border-t pt-2 text-base font-semibold">Total</dt>
                  <dd className="border-t pt-2 text-base font-semibold tabular-nums">{format.money(sum((line) => line.total))}</dd>
                </dl>
              </div>
            </div>
          </Card>
        </div>
        {/* Not printed: for staff, like the detail page's card under the sheet. */}
        <Card className="gap-0 p-5 shadow-card">
          <FormField
            control={form.control}
            name="remarks"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="font-semibold">Remarks</FormLabel>
                <FormControl>
                  <Textarea rows={2} maxLength={2000} placeholder="e.g. Price agreed with the supplier on the phone" {...field} />
                </FormControl>
                <p className="text-xs text-muted-foreground">Internal: not printed on the purchase order.</p>
                <FormMessage />
              </FormItem>
            )}
          />
        </Card>
        {/* Also in the top bar: here it's where someone filling the form from top to bottom ends up. */}
        <div className="flex flex-wrap items-center justify-end gap-3">
          {note && <p className="text-sm text-muted-foreground">{note}</p>}
          <Button type="submit" variant="positive" size="lg" disabled={saveDisabled}>
            <SaveIcon />
            {pending ? "Saving…" : submitLabel}
          </Button>
        </div>
      </form>
    </Form>
  )
}

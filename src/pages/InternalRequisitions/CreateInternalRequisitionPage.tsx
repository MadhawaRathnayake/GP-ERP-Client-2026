import { zodResolver } from "@hookform/resolvers/zod"
import { CheckIcon, PackageIcon, PlusIcon, SaveIcon, XIcon } from "lucide-react"
import { useMemo, useState } from "react"
import { useFieldArray, useForm, useWatch } from "react-hook-form"
import { useNavigate } from "react-router-dom"
import { z } from "zod"
import { company } from "@/app/company"
import { useMe } from "@/app/auth"
import { useAddressCountry } from "@/app/countries"
import { useFormat, useSettings } from "@/app/settings"
import { RequiredMark } from "@/components/FormSection"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, TopBarButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { newRequestKey } from "@/lib/http"
import { useWarehouses } from "@/pages/Admin/api"
import { fillable } from "@/pages/MoneyDocuments/lineForm"
import { useProducts } from "@/pages/Products/api"
import { ProductPickerDialog, ProductThumbnail } from "@/pages/Products/ProductPicker"
import type { ProductRow } from "@/pages/Products/types"
import { useSuppliers } from "@/pages/Suppliers/api"
import { SupplierPicker } from "@/pages/Suppliers/SupplierPicker"
import { useCreateInternalRequisition } from "./api"
import type { InternalRequisition, NewInternalRequisition } from "./types"

const backCardClass = "absolute inset-x-0 top-0 h-14 overflow-hidden rounded-2xl shadow-md shadow-primary/20"
const backCardFadeClass = "h-full bg-linear-to-r from-transparent via-card/35 to-card/70"
const glassCardClass =
  "relative gap-0 overflow-hidden border-white/60 bg-card/75 py-0 shadow-2xl shadow-primary/15 inset-shadow-sm inset-shadow-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-card/70 dark:shadow-black/40 dark:inset-shadow-white/10"
const glassEdgeClass =
  "pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent"

const schema = z.object({
  supplierId: z.string().min(1, "Choose a supplier"),
  isInternational: z.boolean(),
  // "" = not set.
  eta: z.string(),
  lines: z
    .array(
      z.object({
        productId: z.string(),
        sku: z.string(),
        title: z.string(),
        quantity: z.string().regex(/^[1-9]\d{0,5}$/, "Whole number, 1 or more"),
      }),
    )
    .min(1, "Add at least one product")
    .max(200, "Up to 200 products"),
})

type InternalRequisitionValues = z.infer<typeof schema>

interface InternalRequisitionFormProps {
  title: string
  submitLabel: string
  pending: boolean
  // Set when editing.
  requisition?: InternalRequisition
  onSubmit: (requisition: NewInternalRequisition) => Promise<unknown>
}

export function CreateInternalRequisitionPage() {
  const navigate = useNavigate()
  const [requestKey] = useState(newRequestKey)
  const createRequisition = useCreateInternalRequisition(requestKey)

  return (
    <div className="space-y-4">
      <TopBarActions>
        <BackButton to="/internal-requisitions" label="Internal requisitions" />
      </TopBarActions>
      <InternalRequisitionForm
        title="New internal requisition"
        submitLabel="Create"
        pending={createRequisition.isPending}
        onSubmit={(requisition) =>
          createRequisition.mutateAsync(requisition).then((created) => navigate(`/internal-requisitions/${created.id}`, { replace: true }))
        }
      />
    </div>
  )
}

// Shared by the create and edit pages, laid out as the printed IR (InternalRequisitionDocument.tsx). The date and
// "Created by" aren't asked: they're when and by whom it's saved.
export function InternalRequisitionForm({ title, submitLabel, pending, requisition, onSubmit }: InternalRequisitionFormProps) {
  const format = useFormat()
  const { data: me } = useMe()
  const { data: settings } = useSettings()
  const addressCountry = useAddressCountry()
  const suppliers = useSuppliers()
  const products = useProducts()
  const warehouses = useWarehouses()
  const [pickerOpen, setPickerOpen] = useState(false)

  const form = useForm<InternalRequisitionValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      supplierId: requisition?.supplierId ?? "",
      isInternational: requisition?.isInternational ?? false,
      eta: requisition?.eta ?? "",
      lines:
        requisition?.items.map((item) => ({
          productId: item.productId,
          sku: item.product.sku,
          title: item.product.title,
          quantity: String(item.quantity),
        })) ?? [],
    },
  })

  const lines = useFieldArray({ control: form.control, name: "lines" })
  const lineValues = useWatch({ control: form.control, name: "lines" })
  const supplierId = useWatch({ control: form.control, name: "supplierId" })
  const productsById = useMemo(() => new Map(products.data?.map((product) => [product.id, product])), [products.data])

  const supplier = suppliers.data?.find((item) => item.id === supplierId)

  const date = requisition?.createdAt.slice(0, 10) ?? new Date().toLocaleDateString("en-CA", { timeZone: settings?.timezone })

  const linesError = form.formState.errors.lines?.message ?? form.formState.errors.lines?.root?.message

  // The required details, in the order the form asks for them; the first one missing is highlighted.
  const steps = [
    { label: "Supplier", done: supplierId !== "" },
    { label: "Products", done: lineValues.length > 0 },
  ]

  const next = steps.find((step) => !step.done)?.label

  const saveDisabled = pending || (requisition !== undefined && !form.formState.isDirty)

  // Each line shows the product's stock as it is now; the server keeps the figures from when the IR is saved. A saved
  // line's product may have left the list, so its image and figures fall back to what the IR returned.
  const lineProduct = (productId: string) => {
    const product = productsById.get(productId)
    const saved = requisition?.items.find((item) => item.productId === productId)
    return {
      imageUrl: product?.imageUrl ?? saved?.product.imageUrl ?? null,
      available: product?.stockAvailable ?? saved?.stockInHand,
      onHand: product?.stockOnHand ?? [],
    }
  }

  const warehouseName = (id: number) => warehouses.data?.find((warehouse) => warehouse.id === id)?.name ?? "…"

  // A product appears once; change its quantity instead of adding it again.
  const addProduct = (product: ProductRow) => {
    if (lineValues.some((line) => line.productId === product.id)) return
    lines.append({ productId: product.id, sku: product.sku, title: product.title, quantity: "1" })
  }

  // A refusal is already shown by the mutation's toast.
  const submit = (values: InternalRequisitionValues) =>
    onSubmit({
      supplierId: values.supplierId,
      isInternational: values.isInternational,
      eta: values.eta || null,
      items: values.lines.map((line) => ({ productId: line.productId, quantity: Number(line.quantity) })),
    }).catch(() => undefined)

  return (
    <Form {...form}>
      <TopBarActions>
        {/* The top bar is outside the <form>; the `form` attribute ties the button to it. */}
        <TopBarButton
          tone="main"
          type="submit"
          form="internal-requisition-form"
          icon={SaveIcon}
          label={pending ? "Saving…" : submitLabel}
          disabled={saveDisabled}
        />
      </TopBarActions>
      <form id="internal-requisition-form" onSubmit={form.handleSubmit(submit)} className="mx-auto max-w-6xl space-y-5">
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
            name="isInternational"
            render={({ field }) => (
              <FormItem className="gap-1">
                <div className="flex items-center gap-2.5 rounded-xl border bg-card px-3 py-2.5 shadow-xs">
                  <FormControl>
                    <Checkbox ref={field.ref} checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
                  </FormControl>
                  <FormLabel className="font-medium">International</FormLabel>
                </div>
                <p className="max-w-64 text-xs text-muted-foreground">No purchase order: goods are received against the IR.</p>
              </FormItem>
            )}
          />
        </div>
        <div className="relative pt-3">
          <div aria-hidden className={cn(backCardClass, "bg-primary")}>
            <div className={backCardFadeClass} />
          </div>
          <Card className={glassCardClass}>
            <div className={glassEdgeClass} />
            <div className="flex flex-col gap-7 p-5 text-sm sm:p-8">
              <div className="flex flex-col gap-6 sm:flex-row sm:justify-between">
                <div className="w-full max-w-md space-y-4">
                  <img src="/document-logo.png" alt={company.name} className="w-48 sm:w-56" />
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
                            saved={requisition?.supplier}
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
                </div>
                <div className="w-full sm:w-80">
                  <h2 className="mb-3 text-base font-semibold tracking-widest">INTERNAL REQUISITION</h2>
                  <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
                    <dt className="text-muted-foreground">Date</dt>
                    <dd className="text-right">{format.date(date)}</dd>
                    <dt className="text-muted-foreground">IR No.</dt>
                    <dd className={cn("text-right", !requisition && "text-muted-foreground")}>
                      {requisition?.internalRequisitionNumber ?? "Given when saved"}
                    </dd>
                    <dt className="text-muted-foreground">Supplier Code</dt>
                    <dd className={cn("text-right", !supplier && "text-muted-foreground")}>{supplier?.code ?? "—"}</dd>
                    <dt className="text-muted-foreground">Created by</dt>
                    <dd className="text-right">{requisition?.creator?.name ?? me?.name}</dd>
                    <dt className="text-muted-foreground">ETA</dt>
                    <dd>
                      <FormField
                        control={form.control}
                        name="eta"
                        render={({ field }) => (
                          <FormItem>
                            <FormControl>
                              <Input type="date" aria-label="ETA (expected arrival)" className={fillable} {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </dd>
                  </dl>
                </div>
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
                    <span className="text-muted-foreground">Search by name or SKU.</span>
                    <span className="mt-1 inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-4 font-medium text-primary-foreground">
                      <PlusIcon className="size-4" />
                      Add products
                    </span>
                  </button>
                ) : (
                  <div className="overflow-x-auto">
                    <Table className="min-w-[40rem]">
                      <TableHeader className="bg-muted/50">
                        <TableRow>
                          <TableHead className="w-10 text-center">#</TableHead>
                          <TableHead>Item description</TableHead>
                          <TableHead className="text-center">Image</TableHead>
                          <TableHead>Order qty</TableHead>
                          <TableHead className="text-right">Available qty</TableHead>
                          <TableHead />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {lines.fields.map((line, index) => {
                          const product = lineProduct(line.productId)
                          return (
                            <TableRow key={line.id} className="align-top [&>td]:py-3">
                              <TableCell className="pt-5 text-center text-muted-foreground">{index + 1}</TableCell>
                              <TableCell className="max-w-72 pt-4 whitespace-normal">
                                <p className="font-medium">{line.title}</p>
                                <p className="font-mono text-xs text-muted-foreground">{line.sku}</p>
                              </TableCell>
                              <TableCell>
                                <span className="flex justify-center">
                                  <ProductThumbnail src={product.imageUrl} alt={line.title} />
                                </span>
                              </TableCell>
                              <TableCell>
                                <FormField
                                  control={form.control}
                                  name={`lines.${index}.quantity`}
                                  render={({ field }) => (
                                    <FormItem className="w-24">
                                      <FormControl>
                                        <Input className={cn(fillable, "w-full text-right")} inputMode="numeric" aria-label="Order qty" {...field} onFocus={(event) => event.currentTarget.select()} onChange={(event) => field.onChange(event.target.value.replace(/\D/g, ""))} />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                              </TableCell>
                              <TableCell className="pt-5 text-right tabular-nums">
                                <p>{product.available ?? "—"}</p>
                                {product.onHand.map((level) => (
                                  <p key={level.warehouseId} className="text-xs text-muted-foreground">
                                    {warehouseName(level.warehouseId)} {level.onHand}
                                  </p>
                                ))}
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
                    <button
                      type="button"
                      onClick={() => setPickerOpen(true)}
                      className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-primary/50 bg-primary/5 px-5 py-3 font-medium text-primary transition-colors hover:bg-primary/10"
                    >
                      <PlusIcon className="size-4" />
                      Add products
                    </button>
                  </div>
                )}
                {linesError && (
                  <p role="alert" className="mt-2 text-sm text-destructive">
                    {linesError}
                  </p>
                )}
                <ProductPickerDialog open={pickerOpen} onOpenChange={setPickerOpen} addedIds={lineValues.map((line) => line.productId)} onAdd={addProduct} />
              </div>
            </div>
          </Card>
        </div>
        {/* Also in the top bar: here it's where someone filling the form from top to bottom ends up. */}
        <div className="flex flex-wrap items-center justify-end gap-3">
          <Button type="submit" variant="positive" size="lg" disabled={saveDisabled}>
            <SaveIcon />
            {pending ? "Saving…" : submitLabel === "Create" ? "Create internal requisition" : submitLabel}
          </Button>
        </div>
      </form>
    </Form>
  )
}

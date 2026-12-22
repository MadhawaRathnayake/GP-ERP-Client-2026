import { zodResolver } from "@hookform/resolvers/zod"
import { CheckIcon, ListChecksIcon, SaveIcon } from "lucide-react"
import { useState } from "react"
import { useFieldArray, useForm, useWatch } from "react-hook-form"
import { useNavigate, useParams } from "react-router-dom"
import { z } from "zod"
import { company } from "@/app/company"
import { useAddressCountry } from "@/app/countries"
import { useSettings } from "@/app/settings"
import { RequiredMark } from "@/components/FormSection"
import { PageLoader } from "@/components/PageLoader"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, TopBarButton } from "@/components/TopBarButton"
import { WarehouseSelect } from "@/components/WarehouseSelect"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { newRequestKey } from "@/lib/http"
import { fillable } from "@/pages/MoneyDocuments/lineForm"
import { deliverTo } from "@/pages/MoneyDocuments/PurchaseOrders/types"
import { ProductThumbnail } from "@/pages/Products/ProductPicker"
import { supplierTelephone } from "@/pages/InternalRequisitions/types"
import { useAddDelivery, useEditDelivery, useGoodsReceivedNote } from "./api"
import {
  isReceiving,
  statusLabels,
  type DeliveryFields,
  type GoodsReceivedNote,
  type GoodsReceivedNoteDelivery,
  type GoodsReceivedNoteStatus,
} from "./types"

// What saving does to stock, said under the form.
function deliveryHint(status: GoodsReceivedNoteStatus, delivery: GoodsReceivedNoteDelivery | undefined) {
  if (status === "draft") return "Nothing goes into stock until the GRN is marked partially completed or completed."
  if (delivery?.stockedAt) return "The difference moves in stock when it's saved. Goods already sold, committed or moved can't be taken back."
  return "The products go into stock when it's saved. Serial numbers can be added on the GRN now or later."
}

// The quantity this delivery brought of a product (0 when it didn't).
function quantityIn(delivery: GoodsReceivedNoteDelivery | undefined, productId: string) {
  return delivery?.items.find((item) => item.productId === productId)?.quantity ?? 0
}

const backCardClass = "absolute inset-x-0 top-0 h-14 overflow-hidden rounded-2xl shadow-md shadow-primary/20"
const backCardFadeClass = "h-full bg-linear-to-r from-transparent via-card/35 to-card/70"
const glassCardClass =
  "relative gap-0 overflow-hidden border-white/60 bg-card/75 py-0 shadow-2xl shadow-primary/15 inset-shadow-sm inset-shadow-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-card/70 dark:shadow-black/40 dark:inset-shadow-white/10"
const glassEdgeClass =
  "pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent"

const schema = z.object({
  // Starts empty (null) for a new delivery. `: boolean` keeps the field's type number | null, so the form's input and
  // output types match.
  warehouseId: z.number().nullable().refine((id): boolean => id !== null, "Choose where the goods arrived"),
  receivedDate: z.string().min(1, "Choose the date"),
  supplierInvoiceNumber: z.string().trim().max(100),
  remarks: z.string().trim().max(500),
  lines: z
    .array(
      z
        .object({
          productId: z.string(),
          // Typed as text and converted on submit.
          quantity: z.string().regex(/^\d{1,7}$/, "Whole number, 0 or more"),
          remarks: z.string().trim().max(500),
          excessReason: z.string().trim().max(500),
          // The order line's quantity and what the other deliveries brought; the server checks the same.
          ordered: z.number(),
          receivedElsewhere: z.number(),
        })
        .superRefine((line, ctx) => {
          if (line.receivedElsewhere + Number(line.quantity) > line.ordered && !line.excessReason) {
            ctx.addIssue({ code: "custom", path: ["excessReason"], message: "More than ordered: say why" })
          }
        }),
    )
    .refine((lines) => lines.some((line) => Number(line.quantity) > 0), "Receive at least one product"),
})

type DeliveryValues = z.infer<typeof schema>

interface DeliveryFormProps {
  note: GoodsReceivedNote
  // The delivery being edited; undefined for a new one.
  delivery: GoodsReceivedNoteDelivery | undefined
  pending: boolean
  // Shown above the submit button.
  hint: string
  onSubmit: (fields: DeliveryFields) => Promise<unknown>
}

// Enters a new delivery (e.g. one container) on a GRN, or edits one. In a draft nothing moves; once the GRN is partially
// completed the server moves the stock, and refuses an edit that would take back goods already sold, committed or moved.
export function GoodsReceivedNoteDeliveryPage() {
  const { id = "", deliveryNo } = useParams()
  const navigate = useNavigate()
  const { data: note, isPending, isError, error } = useGoodsReceivedNote(id)
  const [requestKey] = useState(newRequestKey)
  const addDelivery = useAddDelivery(requestKey)
  const editDelivery = useEditDelivery()

  const delivery = deliveryNo ? note?.deliveries.find((row) => row.deliveryNo === Number(deliveryNo)) : undefined

  const open = () => navigate(`/goods-received-notes/${id}`, { replace: true })

  const save = (fields: DeliveryFields) =>
    (delivery
      ? editDelivery.mutateAsync({ id: Number(id), deliveryNo: delivery.deliveryNo, ...fields })
      : addDelivery.mutateAsync({ id: Number(id), ...fields })
    ).then(open)

  return (
    <div className="space-y-4">
      <TopBarActions>
        <BackButton to={`/goods-received-notes/${id}`} label={note?.grnNumber ?? "GRN"} />
      </TopBarActions>
      {isPending ? (
        <PageLoader />
      ) : isError ? (
        <QueryError error={error} />
      ) : !isReceiving(note.status) ? (
        <p className="text-sm text-muted-foreground">{note.grnNumber} is {statusLabels[note.status].toLowerCase()}: its deliveries can't be changed.</p>
      ) : deliveryNo && (!delivery || delivery.isImported) ? (
        <p className="text-sm text-muted-foreground">This delivery can't be edited here (it isn't on {note.grnNumber}, or it was imported from the old system).</p>
      ) : (
        <DeliveryForm
          note={note}
          delivery={delivery}
          pending={addDelivery.isPending || editDelivery.isPending}
          hint={deliveryHint(note.status, delivery)}
          onSubmit={save}
        />
      )}
    </div>
  )
}

// Laid out like the printed GRN. One line per order line, as the old form had: what came this time, 0 for what didn't
// come. Any quantity may arrive; more than ordered needs a reason on the line. "Prepared by" isn't asked: it's who saves it.
function DeliveryForm({ note, delivery, pending, hint, onSubmit }: DeliveryFormProps) {
  const { data: settings } = useSettings()
  const addressCountry = useAddressCountry()

  const form = useForm<DeliveryValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      // Asked for every new delivery (decision 7 of the warehouses plan): no default, so goods never land somewhere by
      // accident.
      warehouseId: delivery?.warehouseId ?? null,
      // Dated today (company timezone, YYYY-MM-DD) unless changed.
      receivedDate: delivery?.receivedDate ?? new Date().toLocaleDateString("en-CA", { timeZone: settings?.timezone }),
      supplierInvoiceNumber: delivery?.supplierInvoiceNumber ?? "",
      remarks: delivery?.remarks ?? "",
      lines: note.items.map((item) => ({
        productId: item.productId,
        quantity: String(quantityIn(delivery, item.productId)),
        remarks: delivery?.items.find((row) => row.productId === item.productId)?.remarks ?? "",
        excessReason: item.excessReason ?? "",
        ordered: item.orderedQuantity,
        receivedElsewhere: item.receivedQuantity - quantityIn(delivery, item.productId),
      })),
    },
  })

  const lines = useFieldArray({ control: form.control, name: "lines" })
  const warehouseId = useWatch({ control: form.control, name: "warehouseId" })
  const lineValues = useWatch({ control: form.control, name: "lines" })

  const linesError = form.formState.errors.lines?.message ?? form.formState.errors.lines?.root?.message

  const receivedNow = lineValues.reduce((total, line) => total + (Number(line.quantity) || 0), 0)

  // The required details, in the order the form asks for them; the first one missing is highlighted.
  const steps = [
    { label: "Warehouse", done: warehouseId !== null },
    { label: "Quantities received", done: receivedNow > 0 },
  ]

  const next = steps.find((step) => !step.done)?.label

  const title = delivery ? `Edit delivery ${delivery.deliveryNo} on ${note.grnNumber}` : `Enter a delivery on ${note.grnNumber}`

  const saveLabel = delivery ? "Save delivery" : "Enter delivery"

  const isOver = (index: number) => {
    const line = lineValues[index]
    return line !== undefined && line.receivedElsewhere + (Number(line.quantity) || 0) > line.ordered
  }

  const receiveEverything = () =>
    lineValues.forEach((line, index) =>
      form.setValue(`lines.${index}.quantity`, String(Math.max(0, line.ordered - line.receivedElsewhere)), { shouldDirty: true, shouldValidate: true }),
    )

  // A refusal is already shown by the mutation's toast.
  const submit = (values: DeliveryValues) =>
    onSubmit({
      warehouseId: values.warehouseId!,
      receivedDate: values.receivedDate,
      supplierInvoiceNumber: values.supplierInvoiceNumber || null,
      remarks: values.remarks || null,
      items: values.lines.map((line, index) => ({
        productId: line.productId,
        quantity: Number(line.quantity),
        remarks: line.remarks || null,
        excessReason: isOver(index) ? line.excessReason : undefined,
      })),
    }).catch(() => undefined)

  return (
    <Form {...form}>
      <TopBarActions>
        {/* The top bar is outside the <form>; the `form` attribute ties the button to it. */}
        <TopBarButton tone="main" type="submit" form="delivery-form" icon={SaveIcon} label={pending ? "Saving…" : saveLabel} disabled={pending} />
      </TopBarActions>
      <form id="delivery-form" onSubmit={form.handleSubmit(submit)} className="mx-auto max-w-6xl space-y-5">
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
              {/* Letterhead: the logo and company on the left, the GRN's details on the right. */}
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
                  <h2 className="mb-3 text-base font-semibold tracking-widest">GOODS RECEIVED NOTE</h2>
                  <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
                    <dt className="text-muted-foreground">
                      Date
                      <RequiredMark />
                    </dt>
                    <dd>
                      <FormField
                        control={form.control}
                        name="receivedDate"
                        render={({ field }) => (
                          <FormItem>
                            <FormControl>
                              <Input type="date" aria-label="Date received" className={fillable} {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </dd>
                    <dt className="text-muted-foreground">GRN No.</dt>
                    <dd className="text-right">{note.grnNumber}</dd>
                    <dt className="text-muted-foreground">{note.internalRequisition.purchaseOrder ? "PO No." : "IR No."}</dt>
                    <dd className="text-right">
                      {note.internalRequisition.purchaseOrder?.purchaseOrderNumber ?? note.internalRequisition.internalRequisitionNumber}
                    </dd>
                    <dt className="text-muted-foreground">Supplier Invoice No.</dt>
                    <dd>
                      <FormField
                        control={form.control}
                        name="supplierInvoiceNumber"
                        render={({ field }) => (
                          <FormItem>
                            <FormControl>
                              <Input maxLength={100} aria-label="Supplier invoice number" placeholder="e.g. INV-20431" className={fillable} {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </dd>
                  </dl>
                </div>
              </div>
              {/* Supplier on the left, the receiver and warehouse on the right, as on the printed GRN. */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-0.5 rounded-lg border-[1.5px] border-foreground/70 p-4 leading-relaxed">
                  <p className="mb-1 font-semibold">Supplier</p>
                  <p className="font-medium">{note.supplier.name}</p>
                  <p className="text-muted-foreground">{note.supplier.code}</p>
                  {(note.supplier.city || note.supplier.country) && (
                    <p>{[note.supplier.city, addressCountry(note.supplier.country)].filter(Boolean).join(", ")}</p>
                  )}
                  {note.supplier.email && <p>{note.supplier.email}</p>}
                  {note.supplier.phones.length > 0 && <p>{supplierTelephone(note.supplier)}</p>}
                </div>
                <FormField
                  control={form.control}
                  name="warehouseId"
                  render={({ field }) => (
                    <FormItem
                      className={cn(
                        "gap-1 rounded-lg p-4 leading-relaxed",
                        field.value !== null ? "border-[1.5px] border-foreground/70" : "border-[1.5px] border-dashed border-primary/50 bg-primary/5",
                      )}
                    >
                      <p className="mb-1 font-semibold">Received By</p>
                      {deliverTo.map((line, index) => (
                        <p key={line} className={cn(index === 0 && "font-medium")}>
                          {line}
                        </p>
                      ))}
                      <FormLabel className="mt-3">
                        Warehouse the goods arrived at
                        <RequiredMark />
                      </FormLabel>
                      <FormControl>
                        <WarehouseSelect value={field.value} onChange={field.onChange} className={cn(fillable, "w-full")} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">Products received</p>
                  <Button type="button" variant="outline" size="sm" onClick={receiveEverything}>
                    <ListChecksIcon />
                    Everything outstanding came
                  </Button>
                </div>
                <div className="overflow-x-auto">
                  <Table className="min-w-[56rem]">
                    <TableHeader className="bg-muted/50">
                      <TableRow>
                        <TableHead className="w-10 text-center">#</TableHead>
                        <TableHead>Item description</TableHead>
                        <TableHead className="text-center">Image</TableHead>
                        <TableHead className="text-right">Ordered</TableHead>
                        <TableHead className="text-right">Other deliveries</TableHead>
                        <TableHead>This delivery</TableHead>
                        <TableHead>Remarks</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {lines.fields.map((field, index) => {
                        const item = note.items[index]
                        if (!item) return null
                        return (
                          <TableRow key={field.id} className="align-top [&>td]:py-3">
                            <TableCell className="pt-5 text-center text-muted-foreground">{index + 1}</TableCell>
                            <TableCell className="max-w-64 pt-4 whitespace-normal">
                              <p className="font-medium">{item.product.title}</p>
                              <p className="font-mono text-xs text-muted-foreground">{item.product.sku}</p>
                              {item.product.trackingType === "serial" && <p className="text-xs text-muted-foreground">Serial numbers optional</p>}
                            </TableCell>
                            <TableCell>
                              <span className="flex justify-center">
                                <ProductThumbnail src={item.product.imageUrl} alt={item.product.title} />
                              </span>
                            </TableCell>
                            <TableCell className="pt-5 text-right tabular-nums">{item.orderedQuantity}</TableCell>
                            <TableCell className="pt-5 text-right tabular-nums text-muted-foreground">{item.receivedQuantity - quantityIn(delivery, item.productId)}</TableCell>
                            <TableCell>
                              <FormField
                                control={form.control}
                                name={`lines.${index}.quantity`}
                                render={({ field: input }) => (
                                  <FormItem className="w-24">
                                    <FormControl>
                                      <Input
                                        className={cn(fillable, "w-full text-right")}
                                        inputMode="numeric"
                                        aria-label="Received in this delivery"
                                        {...input}
                                        onFocus={(event) => event.currentTarget.select()}
                                        onChange={(event) => input.onChange(event.target.value.replace(/\D/g, ""))}
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            </TableCell>
                            <TableCell>
                              <FormField
                                control={form.control}
                                name={`lines.${index}.remarks`}
                                render={({ field: input }) => (
                                  <FormItem>
                                    <FormControl>
                                      <Input className="min-w-40" maxLength={500} aria-label="Line remarks" placeholder="e.g. 2 boxes damaged" {...input} />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                              {isOver(index) && (
                                <FormField
                                  control={form.control}
                                  name={`lines.${index}.excessReason`}
                                  render={({ field: input }) => (
                                    <FormItem className="mt-2">
                                      <FormLabel className="text-xs">
                                        Why more than ordered
                                        <RequiredMark />
                                      </FormLabel>
                                      <FormControl>
                                        <Input className={cn(fillable, "min-w-40")} maxLength={500} placeholder="e.g. Supplier sent 2 free units" {...input} />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                              )}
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
              </div>
              <FormField
                control={form.control}
                name="remarks"
                render={({ field }) => (
                  <FormItem className="max-w-md">
                    <FormLabel className="font-semibold">Remarks</FormLabel>
                    <FormControl>
                      <Textarea rows={2} maxLength={500} placeholder="e.g. Container MSKU 123456-7" className={fillable} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </Card>
        </div>
        {/* Also in the top bar: here it's where someone filling the form from top to bottom ends up. */}
        <div className="flex flex-wrap items-center justify-end gap-3">
          <p className="text-sm text-muted-foreground">{hint}</p>
          <Button type="submit" variant="positive" size="lg" disabled={pending}>
            <SaveIcon />
            {pending ? "Saving…" : saveLabel}
          </Button>
        </div>
      </form>
    </Form>
  )
}

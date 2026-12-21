import { zodResolver } from "@hookform/resolvers/zod"
import { CheckIcon, ListChecksIcon, SaveIcon } from "lucide-react"
import { useState } from "react"
import { useFieldArray, useForm, useWatch } from "react-hook-form"
import { useNavigate, useSearchParams } from "react-router-dom"
import { z } from "zod"
import { company } from "@/app/company"
import { useMe } from "@/app/auth"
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
import { useSuppliers } from "@/pages/Suppliers/api"
import { useAddDelivery, useCreateGoodsReceivedNote, useOrderReceipt } from "./api"
import type { DeliveryFields, OrderReceipt } from "./types"

// "purchase order GPPO-0001" or "international IR GPIR-0003": what the goods are received against.
function orderLabel(receipt: Pick<OrderReceipt, "purchaseOrder" | "internalRequisitionNumber">) {
  return receipt.purchaseOrder
    ? `purchase order ${receipt.purchaseOrder.purchaseOrderNumber}`
    : `international IR ${receipt.internalRequisitionNumber}`
}

const backCardClass = "absolute inset-x-0 top-0 h-14 overflow-hidden rounded-2xl shadow-md shadow-primary/20"
const backCardFadeClass = "h-full bg-linear-to-r from-transparent via-card/35 to-card/70"
const glassCardClass =
  "relative gap-0 overflow-hidden border-white/60 bg-card/75 py-0 shadow-2xl shadow-primary/15 inset-shadow-sm inset-shadow-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-card/70 dark:shadow-black/40 dark:inset-shadow-white/10"
const glassEdgeClass =
  "pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent"

const schema = z.object({
  // Starts empty (null). `: boolean` keeps the field's type number | null, so the form's input and output types match.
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
          // What is still outstanding on the order; the server refuses more.
          outstanding: z.number(),
        })
        .superRefine((line, ctx) => {
          if (Number(line.quantity) > line.outstanding) {
            ctx.addIssue({ code: "custom", path: ["quantity"], message: `At most ${line.outstanding}` })
          }
        }),
    )
    .refine((lines) => lines.some((line) => Number(line.quantity) > 0), "Receive at least one product"),
})

type DeliveryValues = z.infer<typeof schema>

interface DeliveryFormProps {
  title: string
  pending: boolean
  // The order's lines, with what is still outstanding.
  receipt: OrderReceipt
  // Shown above the submit button.
  note: string
  onSubmit: (fields: DeliveryFields) => Promise<unknown>
}

// Records a delivery (e.g. one container) of an order: the first one makes the order's GRN, later ones are added to it.
export function CreateGoodsReceivedNotePage() {
  const [searchParams] = useSearchParams()

  const requisitionId = searchParams.get("internalRequisitionId")

  return (
    <div className="space-y-4">
      <TopBarActions>
        <BackButton to="/goods-received-notes" label="Goods received notes" />
      </TopBarActions>
      {requisitionId ? (
        <DeliveryForOrder internalRequisitionId={requisitionId} />
      ) : (
        <p className="text-sm text-muted-foreground">
          Goods are received against an approved purchase order or an approved international internal requisition:
          open it and choose "Record delivery".
        </p>
      )}
    </div>
  )
}

function DeliveryForOrder({ internalRequisitionId }: { internalRequisitionId: string }) {
  const navigate = useNavigate()
  const receipt = useOrderReceipt(internalRequisitionId)
  const [requestKey] = useState(newRequestKey)
  const createNote = useCreateGoodsReceivedNote(requestKey)
  // The same key: if the GRN was made but its answer lost, the retry arrives as a delivery on it and is still found.
  const addDelivery = useAddDelivery(requestKey)

  if (receipt.isPending) return <PageLoader />

  if (receipt.isError) return <QueryError error={receipt.error} />

  // The server refuses it too; say why instead of showing a form that can't be saved.
  if (receipt.data.blockedReason) return <p className="text-sm text-muted-foreground">{receipt.data.blockedReason}.</p>

  const existing = receipt.data.goodsReceivedNote

  const open = (id: number) => navigate(`/goods-received-notes/${id}`, { replace: true })

  const hasSerialLines = receipt.data.lines.some((line) => line.product.trackingType === "serial")

  return (
    <DeliveryForm
      title={`Record a delivery of ${orderLabel(receipt.data)}${existing ? ` on ${existing.grnNumber}` : ""}`}
      note={
        hasSerialLines
          ? "The products go into stock when it's saved. Serial numbers can be added on the GRN now or later, or when the units are sold."
          : "The products go into stock when it's saved."
      }
      pending={createNote.isPending || addDelivery.isPending}
      receipt={receipt.data}
      onSubmit={(fields) =>
        (existing
          ? addDelivery.mutateAsync({ id: existing.id, ...fields })
          : createNote.mutateAsync({ internalRequisitionId: receipt.data.internalRequisitionId, ...fields })
        ).then((note) => open(note.id))
      }
    />
  )
}

// Laid out like the printed GRN. One line per order line, as the old form had: what came this time, at most what is
// still outstanding, 0 for what didn't come. "Prepared by" isn't asked: it's who saves it.
function DeliveryForm({ title, pending, receipt, note, onSubmit }: DeliveryFormProps) {
  const { data: me } = useMe()
  const { data: settings } = useSettings()
  const addressCountry = useAddressCountry()
  const suppliers = useSuppliers()

  const form = useForm<DeliveryValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      // Asked every time (decision 7 of the warehouses plan): no default, so goods never land somewhere by accident.
      warehouseId: null,
      // Dated today (company timezone, YYYY-MM-DD) unless changed.
      receivedDate: new Date().toLocaleDateString("en-CA", { timeZone: settings?.timezone }),
      supplierInvoiceNumber: "",
      remarks: "",
      lines: receipt.lines.map((line) => ({ productId: line.productId, quantity: "0", remarks: "", outstanding: line.outstandingQuantity })),
    },
  })

  const lines = useFieldArray({ control: form.control, name: "lines" })
  const warehouseId = useWatch({ control: form.control, name: "warehouseId" })
  const lineValues = useWatch({ control: form.control, name: "lines" })

  const supplier = suppliers.data?.find((row) => row.id === receipt.supplier.id)

  const linesError = form.formState.errors.lines?.message ?? form.formState.errors.lines?.root?.message

  const receivedNow = lineValues.reduce((total, line) => total + (Number(line.quantity) || 0), 0)

  // The required details, in the order the form asks for them; the first one missing is highlighted.
  const steps = [
    { label: "Warehouse", done: warehouseId !== null },
    { label: "Quantities received", done: receivedNow > 0 },
  ]

  const next = steps.find((step) => !step.done)?.label

  const receiveEverything = () =>
    receipt.lines.forEach((line, index) =>
      form.setValue(`lines.${index}.quantity`, String(line.outstandingQuantity), { shouldDirty: true, shouldValidate: true }),
    )

  // A refusal is already shown by the mutation's toast.
  const submit = (values: DeliveryValues) =>
    onSubmit({
      warehouseId: values.warehouseId!,
      receivedDate: values.receivedDate,
      supplierInvoiceNumber: values.supplierInvoiceNumber || null,
      remarks: values.remarks || null,
      items: values.lines.map((line) => ({ productId: line.productId, quantity: Number(line.quantity), remarks: line.remarks || null })),
    }).catch(() => undefined)

  return (
    <Form {...form}>
      <TopBarActions>
        {/* The top bar is outside the <form>; the `form` attribute ties the button to it. */}
        <TopBarButton tone="main" type="submit" form="delivery-form" icon={SaveIcon} label={pending ? "Saving…" : "Record delivery"} disabled={pending} />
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
                    <dd className={cn("text-right", !receipt.goodsReceivedNote && "text-muted-foreground")}>
                      {receipt.goodsReceivedNote?.grnNumber ?? "Given when saved"}
                    </dd>
                    <dt className="text-muted-foreground">{receipt.purchaseOrder ? "PO No." : "IR No."}</dt>
                    <dd className="text-right">{receipt.purchaseOrder?.purchaseOrderNumber ?? receipt.internalRequisitionNumber}</dd>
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
                  <p className="font-medium">{receipt.supplier.name}</p>
                  <p className="text-muted-foreground">{receipt.supplier.code}</p>
                  {supplier && (
                    <>
                      {(supplier.city || supplier.country) && <p>{[supplier.city, addressCountry(supplier.country)].filter(Boolean).join(", ")}</p>}
                      {supplier.email && <p>{supplier.email}</p>}
                      {supplier.phones.length > 0 && <p>{supplier.phones.join(" / ")}</p>}
                    </>
                  )}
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
                      <p>Prepared By: {me?.name}</p>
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
                        <TableHead className="text-right">Received before</TableHead>
                        <TableHead className="text-right">Outstanding</TableHead>
                        <TableHead>Received now</TableHead>
                        <TableHead>Remarks</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {lines.fields.map((field, index) => {
                        const line = receipt.lines[index]
                        if (!line) return null
                        return (
                          <TableRow key={field.id} className={cn("align-top [&>td]:py-3", line.outstandingQuantity === 0 && "text-muted-foreground")}>
                            <TableCell className="pt-5 text-center text-muted-foreground">{index + 1}</TableCell>
                            <TableCell className="max-w-64 pt-4 whitespace-normal">
                              <p className="font-medium">{line.product.title}</p>
                              <p className="font-mono text-xs text-muted-foreground">{line.product.sku}</p>
                              {line.product.trackingType === "serial" && <p className="text-xs text-muted-foreground">Serial numbers optional</p>}
                              {line.outstandingQuantity === 0 && <p className="text-xs">All received</p>}
                            </TableCell>
                            <TableCell>
                              <span className="flex justify-center">
                                <ProductThumbnail src={line.product.imageUrl} alt={line.product.title} />
                              </span>
                            </TableCell>
                            <TableCell className="pt-5 text-right tabular-nums">{line.orderedQuantity}</TableCell>
                            <TableCell className="pt-5 text-right tabular-nums text-muted-foreground">{line.receivedQuantity}</TableCell>
                            <TableCell className="pt-5 text-right font-medium tabular-nums">{line.outstandingQuantity}</TableCell>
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
                                        aria-label="Received now"
                                        disabled={line.outstandingQuantity === 0}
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
          <p className="text-sm text-muted-foreground">{note}</p>
          <Button type="submit" variant="positive" size="lg" disabled={pending}>
            <SaveIcon />
            {pending ? "Saving…" : "Record delivery"}
          </Button>
        </div>
      </form>
    </Form>
  )
}

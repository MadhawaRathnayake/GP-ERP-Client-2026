import { zodResolver } from "@hookform/resolvers/zod"
import { ArrowLeftRightIcon, PackageIcon, PlusIcon, SaveIcon, Trash2Icon } from "lucide-react"
import { useMemo, useState } from "react"
import { useFieldArray, useForm, useWatch } from "react-hook-form"
import { useNavigate, useSearchParams } from "react-router-dom"
import { z } from "zod"
import { FormSection, RequiredMark } from "@/components/FormSection"
import { PageLoader } from "@/components/PageLoader"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, TopBarButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { WarehouseSelect } from "@/components/WarehouseSelect"
import { newRequestKey } from "@/lib/http"
import { useWarehouseName } from "@/pages/Admin/api"
import { useInvoice } from "@/pages/MoneyDocuments/Invoices/api"
import type { Invoice } from "@/pages/MoneyDocuments/Invoices/types"
import { useProducts } from "@/pages/Products/api"
import { ProductPickerDialog, ProductThumbnail } from "@/pages/Products/ProductPicker"
import type { ProductRow } from "@/pages/Products/types"
import { useCreateStockTransfer } from "./api"
import type { NewStockTransfer, StockTransfer } from "./types"

function linesOfTransfer(transfer: StockTransfer): Line[] {
  return transfer.items.map((item) => ({
    productId: item.productId,
    sku: item.product.sku,
    title: item.product.title,
    invoiceId: item.invoiceId,
    invoiceNumber: item.invoice?.invoiceNumber ?? null,
    quantity: String(item.quantity),
  }))
}

// One line per product of the invoice (its lines added up), each moving everything the invoice sold of it.
function linesOfInvoice(invoice: Invoice): Line[] {
  const lines = new Map<string, Line>()

  for (const item of invoice.items) {
    const line = lines.get(item.productId)
    const quantity = Number(line?.quantity ?? 0) + item.quantity
    lines.set(item.productId, {
      productId: item.productId,
      sku: item.product.sku,
      title: item.product.title,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      quantity: String(quantity),
    })
  }

  return [...lines.values()]
}

const warehouseField = z.number().nullable().refine((id): boolean => id !== null, "Choose the warehouse")

const schema = z
  .object({
    fromWarehouseId: warehouseField,
    toWarehouseId: warehouseField,
    remarks: z.string().max(2000, "Up to 2,000 characters"),
    lines: z
      .array(
        z.object({
          productId: z.string(),
          sku: z.string(),
          title: z.string(),
          // A line that moves this invoice's committed stock; null moves available stock.
          invoiceId: z.number().nullable(),
          invoiceNumber: z.string().nullable(),
          quantity: z.string().regex(/^[1-9]\d{0,5}$/, "Whole number, 1 or more"),
        }),
      )
      .min(1, "Add at least one product")
      .max(200, "Up to 200 products"),
  })
  .refine((values) => values.fromWarehouseId === null || values.fromWarehouseId !== values.toWarehouseId, {
    message: "Pick a different warehouse from the one it leaves",
    path: ["toWarehouseId"],
  })

type StockTransferValues = z.infer<typeof schema>
type Line = StockTransferValues["lines"][number]

interface StockTransferFormProps {
  title: string
  submitLabel: string
  back: { to: string; label: string }
  pending: boolean
  // Edit passes the saved transfer; create from a delivery note passes its invoice; plain create starts empty.
  transfer?: StockTransfer
  invoice?: Invoice
  onSubmit: (transfer: NewStockTransfer) => void
}

// Opened plain from the list, or with ?invoiceId= from a delivery note whose goods are in another warehouse: then the
// lines are that invoice's products, moving its committed stock (warehouses plan, decision 10).
export function CreateStockTransferPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const invoiceId = searchParams.get("invoiceId")

  const [requestKey] = useState(newRequestKey)

  const createTransfer = useCreateStockTransfer(requestKey)

  const save = (transfer: NewStockTransfer) =>
    createTransfer.mutate(transfer, { onSuccess: (created) => navigate(`/stock-transfers/${created.id}`, { replace: true }) })

  if (invoiceId) return <CreateForInvoice invoiceId={invoiceId} pending={createTransfer.isPending} onSubmit={save} />

  return (
    <StockTransferForm
      title="Create stock transfer"
      submitLabel="Create"
      back={{ to: "/stock-transfers", label: "Stock transfers" }}
      pending={createTransfer.isPending}
      onSubmit={save}
    />
  )
}

function CreateForInvoice({ invoiceId, pending, onSubmit }: { invoiceId: string; pending: boolean; onSubmit: (transfer: NewStockTransfer) => void }) {
  const invoice = useInvoice(invoiceId)

  const back = { to: "/stock-transfers", label: "Stock transfers" }

  if (invoice.isPending || invoice.isError) {
    return (
      <div className="space-y-4">
        <TopBarActions>
          <BackButton to={back.to} label={back.label} />
        </TopBarActions>
        {invoice.isPending ? <PageLoader /> : <QueryError error={invoice.error} />}
      </div>
    )
  }

  // The server refuses the others too; say why instead of showing a form that can't be saved.
  const movable = invoice.data.status === "finalized" && invoice.data.deliveryNote?.status === "draft"

  if (!movable) {
    return (
      <div className="space-y-4">
        <TopBarActions>
          <BackButton to={back.to} label={back.label} />
        </TopBarActions>
        <p className="text-sm text-muted-foreground">
          Only a finalized invoice whose delivery note isn&apos;t issued yet has stock that can be moved.
        </p>
      </div>
    )
  }

  return (
    <StockTransferForm
      title={`Move the goods of ${invoice.data.invoiceNumber}`}
      submitLabel="Create"
      back={{ to: `/invoices/${invoice.data.id}`, label: invoice.data.invoiceNumber ?? "Invoice" }}
      pending={pending}
      invoice={invoice.data}
      onSubmit={onSubmit}
    />
  )
}

// Shared by the create and edit pages. The date and "prepared by" aren't asked: they're when and by whom it's made.
export function StockTransferForm({ title, submitLabel, back, pending, transfer, invoice, onSubmit }: StockTransferFormProps) {
  const products = useProducts()
  const [pickerOpen, setPickerOpen] = useState(false)
  const form = useForm<StockTransferValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      // An invoice's units are all in one warehouse (decision 10): its goods leave from there.
      fromWarehouseId: transfer?.fromWarehouseId ?? invoice?.serialPicks.find((pick) => pick.serialItem.warehouseId !== null)?.serialItem.warehouseId ?? null,
      toWarehouseId: transfer?.toWarehouseId ?? null,
      remarks: transfer?.remarks ?? "",
      lines: transfer ? linesOfTransfer(transfer) : invoice ? linesOfInvoice(invoice) : [],
    },
  })
  const lines = useFieldArray({ control: form.control, name: "lines" })
  const lineValues = useWatch({ control: form.control, name: "lines" })
  const fromWarehouseId = useWatch({ control: form.control, name: "fromWarehouseId" })
  const fromName = useWarehouseName(fromWarehouseId)
  const productsById = useMemo(() => new Map(products.data?.map((product) => [product.id, product])), [products.data])

  // What the line can take from the source as stock is now: its free stock (on hand − reserved on transfers). A
  // pending transfer being edited already holds its own lines' stock there, so that counts as free for it. The server
  // checks again when saving, against available stock too.
  const freeInSource = (line: Line) => {
    const level = productsById.get(line.productId)?.stockOnHand.find((each) => each.warehouseId === fromWarehouseId)
    const held =
      transfer?.status === "pending" && transfer.fromWarehouseId === fromWarehouseId
        ? (transfer.items.find((item) => item.productId === line.productId && item.invoiceId === line.invoiceId)?.quantity ?? 0)
        : 0
    return (level ? level.onHand - level.reserved : 0) + held
  }

  const linesError = form.formState.errors.lines?.message ?? form.formState.errors.lines?.root?.message

  // A product appears once (and once more per invoice); change its quantity instead of adding it again.
  const addProduct = (product: ProductRow) => {
    if (lineValues.some((line) => line.productId === product.id && line.invoiceId === null)) return
    lines.append({ productId: product.id, sku: product.sku, title: product.title, invoiceId: null, invoiceNumber: null, quantity: "1" })
  }

  const submit = (values: StockTransferValues) =>
    onSubmit({
      // Checked by the schema.
      fromWarehouseId: values.fromWarehouseId!,
      toWarehouseId: values.toWarehouseId!,
      remarks: values.remarks.trim() || null,
      items: values.lines.map((line) => ({ productId: line.productId, quantity: Number(line.quantity), invoiceId: line.invoiceId })),
    })

  return (
    <Form {...form}>
      <TopBarActions>
        <BackButton to={back.to} label={back.label} />
        {/* The top bar is outside the <form>; the `form` attribute ties the button to it. A pending transfer saves only a
            change; a rejected one may be resubmitted as it is (e.g. once the stock is there). */}
        <TopBarButton
          tone="main"
          type="submit"
          form="stock-transfer-form"
          icon={SaveIcon}
          label={pending ? "Saving…" : submitLabel}
          disabled={pending || (transfer?.status === "pending" && !form.formState.isDirty)}
        />
      </TopBarActions>
      <form id="stock-transfer-form" onSubmit={form.handleSubmit(submit)} className="mx-auto max-w-6xl space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <Card className="gap-0 divide-y py-0 shadow-card">
          <FormSection
            title="Warehouses"
            description="Saving reserves the goods in the warehouse they leave, so nobody can sell them on the way."
            icon={ArrowLeftRightIcon}
            tone="blue"
          >
            <FormField
              control={form.control}
              name="fromWarehouseId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    From
                    <RequiredMark />
                  </FormLabel>
                  <FormControl>
                    <WarehouseSelect value={field.value} onChange={field.onChange} className="w-full" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="toWarehouseId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    To
                    <RequiredMark />
                  </FormLabel>
                  <FormControl>
                    <WarehouseSelect value={field.value} onChange={field.onChange} className="w-full" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="remarks"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Remarks</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Stock for the repair team" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </FormSection>
          <section className="space-y-4 p-5">
            <div className="flex items-start gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-chart-2/15 text-chart-2">
                <PackageIcon className="size-4" />
              </span>
              <div>
                <h2 className="font-medium">Products</h2>
                <p className="text-xs text-muted-foreground">Only free stock can be moved: what is on hand and not already on a transfer.</p>
              </div>
            </div>
            {lines.fields.length === 0 ? (
              <p className="text-sm text-muted-foreground">No products added yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>Image</TableHead>
                    <TableHead className="text-right">{fromName ? `Free in ${fromName}` : "Free"}</TableHead>
                    <TableHead>Quantity</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lines.fields.map((line, index) => (
                    <TableRow key={line.id}>
                      <TableCell className="max-w-80 whitespace-normal">
                        <span className="block font-medium">{line.sku}</span>
                        <span className="block text-sm">{line.title}</span>
                        {line.invoiceNumber && (
                          <span className="block text-xs text-muted-foreground">Sold on {line.invoiceNumber}: stays committed to it</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <ProductThumbnail src={productsById.get(line.productId)?.imageUrl ?? null} alt={line.title} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{fromWarehouseId === null ? "—" : freeInSource(line)}</TableCell>
                      <TableCell>
                        <FormField
                          control={form.control}
                          name={`lines.${index}.quantity`}
                          render={({ field }) => (
                            <FormItem>
                              <FormControl>
                                <Input className="w-24" inputMode="numeric" {...field} onFocus={(event) => event.currentTarget.select()} onChange={(event) => field.onChange(event.target.value.replace(/\D/g, ""))} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </TableCell>
                      <TableCell>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="text-destructive"
                          aria-label={`Remove ${line.sku}`}
                          onClick={() => lines.remove(index)}
                        >
                          <Trash2Icon />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {linesError && <p className="text-sm text-destructive">{linesError}</p>}
            <Button type="button" className="w-full" onClick={() => setPickerOpen(true)}>
              <PlusIcon />
              Add products
            </Button>
            <ProductPickerDialog
              open={pickerOpen}
              onOpenChange={setPickerOpen}
              addedIds={lineValues.filter((line) => line.invoiceId === null).map((line) => line.productId)}
              onAdd={addProduct}
            />
          </section>
        </Card>
      </form>
    </Form>
  )
}

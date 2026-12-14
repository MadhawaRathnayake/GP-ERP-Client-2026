import { PackageIcon, PlusIcon, XIcon } from "lucide-react"
import { Fragment, useState } from "react"
import { useFieldArray, useFormContext, useWatch } from "react-hook-form"

import { useFormat } from "@/app/settings"
import { RequiredMark } from "@/components/FormSection"
import { Button } from "@/components/ui/button"
import { FormControl, FormField, FormItem, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { ProductPickerDialog, ProductThumbnail } from "@/pages/Products/ProductPicker"
import { warrantyLabel, type ProductRow } from "@/pages/Products/types"

import { LineBreakdown } from "./LineBreakdown"
import { fillable, newLine, type FormLine } from "./lineForm"
import { fromCents, type Preview } from "./preview"
import { TotalsSummary } from "./TotalsSummary"

interface LinesEditorProps {
  // The form's figures (preview.ts previewAmounts over its `lines`), shown per line and in the totals.
  preview: Preview | null
  productsById: Map<string, ProductRow>
  // The picture of a saved line's product when it has left the product list.
  savedImage?: (productId: string) => string | null | undefined
  // When set, a "Quotation price" column shows each product's price on the quotation (the invoice form).
  quotedPrice?: (productId: string) => number | undefined
  // More than the available stock: allowed as a pre-order (a warning), or refused by the server (an error).
  shortStock: "warning" | "error"
  // Special prices in whole amounts, shown with commas (the quotation form); otherwise with up to 2 decimals.
  wholeSpecialPrice?: boolean
  // Highlights the empty state when adding products is the next step.
  highlight?: boolean
}

/**
 * The product lines of a quotation or invoice form, with the product picker and the totals. Reads and edits the
 * form's `lines` (lineForm.ts lineSchema) through the form context, so it must sit inside the form's <Form>.
 */
export function LinesEditor({ preview, productsById, savedImage, quotedPrice, shortStock, wholeSpecialPrice, highlight }: LinesEditorProps) {
  const format = useFormat()
  const form = useFormContext<{ lines: FormLine[] }>()
  const lines = useFieldArray({ control: form.control, name: "lines" })
  const lineValues = useWatch({ control: form.control, name: "lines" })
  const [pickerOpen, setPickerOpen] = useState(false)
  const linesError = form.formState.errors.lines?.message ?? form.formState.errors.lines?.root?.message

  const addProduct = (product: ProductRow) => {
    if (!lineValues.some((line) => line.productId === product.id)) lines.append(newLine(product))
  }

  return (
    <div>
      {lines.fields.length === 0 ? (
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className={cn(
            "flex w-full flex-col items-center gap-2 rounded-xl border-[1.5px] border-dashed border-primary/50 bg-primary/5 px-5 py-10 text-center transition-colors hover:bg-primary/10",
            highlight && "ring-3 ring-primary/20",
          )}
        >
          <span className="flex items-center gap-2 text-base font-semibold">
            <PackageIcon className="size-5 text-primary" />
            Add the products
            <RequiredMark />
          </span>
          <span className="text-muted-foreground">Search by name or SKU. It's a sales persons responsibility to being aware about the warehouse the products are in stock.</span>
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
                {quotedPrice && <TableHead className="text-right">Quotation price</TableHead>}
                <TableHead className="text-right">Unit price</TableHead>
                <TableHead>Special price</TableHead>
                <TableHead>Discount</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {lines.fields.map((line, index) => {
                const product = productsById.get(line.productId)
                const available = product?.stockAvailable
                const short = available !== undefined && available < (Number(lineValues[index]?.quantity) || 0)
                const quoted = quotedPrice?.(line.productId)
                const figures = preview?.lines[index]
                return (
                  <Fragment key={line.id}>
                    <TableRow className="border-b-0 align-top [&>td]:py-3">
                      <TableCell className="pt-5 text-center text-muted-foreground">{index + 1}</TableCell>
                      <TableCell className="max-w-72 whitespace-normal">
                        <p className="font-medium">{line.description}</p>
                        {/* As the PDF prints under the description; the warranty's end date is set when the invoice is finalized. */}
                        {product?.description && <p className="text-xs text-muted-foreground">{product.description}</p>}
                        <p className="font-mono text-xs text-muted-foreground">{line.sku}</p>
                        {product && product.warrantyMonths > 0 && (
                          <p className="text-xs text-muted-foreground">Warranty Period - {warrantyLabel(product.warrantyMonths)}</p>
                        )}
                      </TableCell>
                      <TableCell>
                        <span className="flex justify-center">
                          <ProductThumbnail src={product?.imageUrl ?? savedImage?.(line.productId) ?? null} alt={line.description} />
                        </span>
                      </TableCell>
                      <TableCell>
                        <FormField
                          control={form.control}
                          name={`lines.${index}.quantity`}
                          render={({ field }) => (
                            <FormItem className="w-20">
                              <FormControl>
                                <Input
                                  className={cn(fillable, "w-full text-right")}
                                  inputMode="numeric"
                                  aria-label="Quantity"
                                  // Selected on focus, so typing replaces the 1 a new line starts with.
                                  onFocus={(event) => event.currentTarget.select()}
                                  {...field}
                                />
                              </FormControl>
                              {available !== undefined && (
                                <p
                                  className={cn(
                                    "text-right text-xs",
                                    !short ? "text-muted-foreground" : shortStock === "error" ? "font-medium text-destructive" : "font-medium text-chart-3",
                                  )}
                                >
                                  {available.toLocaleString()} available
                                </p>
                              )}
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </TableCell>
                      {quotedPrice && (
                        <TableCell className="pt-5 text-right text-muted-foreground tabular-nums">
                          {quoted === undefined ? "—" : format.money(quoted)}
                        </TableCell>
                      )}
                      <TableCell
                        className={cn("pt-5 text-right tabular-nums", lineValues[index]?.specialPrice && "text-muted-foreground line-through")}
                      >
                        {format.money(line.price)}
                      </TableCell>
                      <TableCell>
                        {/* Left blank, the unit price is used; typing one replaces it on this document. */}
                        <FormField
                          control={form.control}
                          name={`lines.${index}.specialPrice`}
                          render={({ field }) => (
                            <FormItem>
                              <FormControl>
                                {wholeSpecialPrice ? (
                                  // The form keeps the digits; the box shows them with commas.
                                  <Input
                                    className={cn(fillable, "w-24 text-right")}
                                    inputMode="numeric"
                                    placeholder="—"
                                    aria-label="Special price"
                                    {...field}
                                    value={field.value && Number(field.value).toLocaleString("en-US")}
                                    onChange={(event) => field.onChange(event.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, ""))}
                                  />
                                ) : (
                                  <Input
                                    className={cn(fillable, "w-28 text-right")}
                                    inputMode="decimal"
                                    placeholder="—"
                                    aria-label="Special price"
                                    {...field}
                                    value={withCommas(field.value)}
                                    onChange={(event) => field.onChange(plainAmount(event.target.value))}
                                  />
                                )}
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
                        {figures && format.money(fromCents(figures.total))}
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
                    {/* How the line's amount is made up, as the server works it out: discount first, then VAT. */}
                    <TableRow className="hover:bg-transparent">
                      <TableCell />
                      <TableCell colSpan={quotedPrice ? 9 : 8} className="pt-0 pb-3">
                        {figures ? (
                          <LineBreakdown
                            subtotal={fromCents(figures.subtotal)}
                            discount={fromCents(figures.discount)}
                            taxable={fromCents(figures.taxable)}
                            vatRate={fromCents(figures.vatRate)}
                            vat={fromCents(figures.vat)}
                            total={fromCents(figures.total)}
                          />
                        ) : (
                          <p className="text-right text-xs text-muted-foreground">The breakdown shows once the line&apos;s figures are filled in correctly.</p>
                        )}
                      </TableCell>
                    </TableRow>
                  </Fragment>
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
      <TotalsSummary preview={preview} />
      <ProductPickerDialog open={pickerOpen} onOpenChange={setPickerOpen} addedIds={lineValues.map((line) => line.productId)} onAdd={addProduct} />
    </div>
  )
}

// A typed amount shown with thousands commas, keeping what is typed after the point ("1250." stays "1,250.").
function withCommas(value: string) {
  const [whole, decimals] = value.split(".")
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
  return decimals === undefined ? grouped : `${grouped}.${decimals}`
}

// The box's text back to the plain amount the form keeps: digits and one point, at most 2 decimals, no leading zeros.
function plainAmount(text: string) {
  const [whole, ...rest] = text.replace(/[^\d.]/g, "").split(".")
  const digits = whole.replace(/^0+(?=\d)/, "")
  return rest.length === 0 ? digits : `${digits || "0"}.${rest.join("").slice(0, 2)}`
}

import { zodResolver } from "@hookform/resolvers/zod"
import { ImageIcon, PlusIcon, SaveIcon, UploadIcon } from "lucide-react"
import { type ReactNode, useRef, useState } from "react"
import { useForm, useFormContext, useWatch } from "react-hook-form"
import { useNavigate } from "react-router-dom"
import { z } from "zod"

import { useSettings } from "@/app/settings"
import { RequiredMark } from "@/components/FormSection"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { useCategories } from "@/pages/Categories/api"
import { fillable } from "@/pages/MoneyDocuments/lineForm"

import { useCreateProduct, useUploadProductImage } from "./api"
import type { NewProduct, Product, TrackingType } from "./types"

const textOrEmpty = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value))

function toFormValues(product: Product | undefined): ProductValues {
  return {
    sku: product?.sku ?? "",
    title: product?.title ?? "",
    categoryId: product?.categoryId ?? "",
    trackingType: product?.trackingType ?? "quantity",
    warrantyMonths: textOrEmpty(product?.warrantyMonths),
    price: textOrEmpty(product?.price),
    cost: textOrEmpty(product?.cost),
    vatRate: textOrEmpty(product?.vatRate),
    additionalInfo: product?.additionalInfo ?? "",
    description: product?.description ?? "",
    manufacturer: product?.manufacturer ?? "",
    countryOfOrigin: product?.countryOfOrigin ?? "",
    slug: product?.slug ?? "",
    imageUrl: product?.imageUrl ?? "",
    documentUrl: product?.documentUrl ?? "",
  }
}

function toNewProduct(values: ProductValues): NewProduct {
  return {
    ...values,
    warrantyMonths: Number(values.warrantyMonths),
    price: Number(values.price),
    cost: Number(values.cost),
    vatRate: values.vatRate === "" ? null : Number(values.vatRate),
    additionalInfo: values.additionalInfo || null,
    description: values.description || null,
    manufacturer: values.manufacturer || null,
    countryOfOrigin: values.countryOfOrigin || null,
    slug: values.slug || null,
    imageUrl: values.imageUrl || null,
    documentUrl: values.documentUrl || null,
  }
}

function partsWithValues(values: ProductValues) {
  return optionalPartNames.filter((part) => optionalParts[part].fields.some((field) => values[field] !== ""))
}

const wholeNumber = z.string().regex(/^\d+$/, "Enter a whole number")

const optionalAmount = z.string().regex(/^(\d+(\.\d{1,2})?)?$/, "Enter an amount, e.g. 1250.50")

const webAddress = z.union([z.literal(""), z.url("Enter a full address, e.g. https://…")])

const schema = z.object({
  sku: z.string().trim().min(1, "SKU is required").max(64),
  title: z.string().trim().min(1, "Title is required").max(200),
  categoryId: z.string().min(1, "Choose a category"),
  trackingType: z.enum(["quantity", "serial"]),
  warrantyMonths: wholeNumber,
  price: optionalAmount,
  cost: optionalAmount,
  vatRate: z
    .string()
    .trim()
    .regex(/^(\d{1,3}(\.\d{1,2})?)?$/, "Enter a percent, e.g. 18 or 7.5")
    .refine((value) => value === "" || Number(value) <= 100, "Up to 100%"),
  additionalInfo: z.string().trim().max(5000),
  description: z.string().trim().max(5000),
  manufacturer: z.string().trim().max(200),
  countryOfOrigin: z.string().trim().max(100),
  slug: z.string().trim().max(200),
  imageUrl: webAddress,
  documentUrl: webAddress,
})

const optionalParts = {
  details: {
    label: "Details",
    fields: ["manufacturer", "countryOfOrigin", "slug", "documentUrl", "additionalInfo"],
  },
} satisfies Record<string, { label: string; fields: TextFieldName[] }>

const optionalPartNames = Object.keys(optionalParts) as OptionalPart[]

const trackingChangeWarnings: Record<TrackingType, string> = {
  quantity:
    "Units already recorded keep their serial numbers. From now on, new documents count this product by quantity (serial numbers optional); drafts already made still need them.",
  serial:
    "Stock already counted has no serial numbers: they are recorded when it is sold (or with Adjust stock → Register). Drafts already made don't ask for them.",
}

const blueBackCardClass =
  "absolute inset-x-0 top-0 h-14 rounded-2xl bg-linear-to-r from-primary/90 via-primary/60 to-primary/30 shadow-md shadow-primary/20"

const glassCardClass =
  "relative gap-0 overflow-hidden border-white/60 bg-card/75 py-0 shadow-2xl shadow-primary/15 inset-shadow-sm inset-shadow-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-card/70 dark:shadow-black/40 dark:inset-shadow-white/10"

type ProductValues = z.infer<typeof schema>
type TextFieldName = Exclude<keyof ProductValues, "categoryId" | "trackingType" | "imageUrl">
type OptionalPart = keyof typeof optionalParts

interface ProductFormProps {
  title: string
  submitLabel: string
  back: { to: string; label: string }
  pending: boolean
  product?: Product
  onSubmit: (product: NewProduct) => void
}

interface PartProps {
  title: string
  divided?: boolean
  onRemove?: () => void
  children: ReactNode
}

interface TextFieldProps {
  name: TextFieldName
  label: string
  placeholder: string
  required?: boolean
  readOnly?: boolean
  keyboard?: "numeric" | "decimal" | "url"
}

interface ImageFieldProps {
  uploading: boolean
  onUpload: (file: File, onUploaded: (url: string) => void) => void
}

export function CreateProductPage() {
  const navigate = useNavigate()
  const createProduct = useCreateProduct()

  const createAndOpenProduct = (product: NewProduct) =>
    createProduct.mutate(product, {
      onSuccess: (created) => navigate(`/products/${created.id}`, { replace: true }),
    })

  return (
    <ProductForm
      title="New product"
      submitLabel="Create product"
      back={{ to: "/products", label: "Products" }}
      pending={createProduct.isPending}
      onSubmit={createAndOpenProduct}
    />
  )
}

export function ProductForm({ title, submitLabel, back, pending, product, onSubmit }: ProductFormProps) {
  const isEditing = product !== undefined

  const form = useForm<ProductValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(product),
  })
  const [shownParts, setShownParts] = useState(() => new Set(partsWithValues(form.getValues())))

  const uploadImage = useUploadProductImage()

  const hiddenParts = optionalPartNames.filter((part) => !shownParts.has(part))
  const saveLabel = pending ? "Saving…" : submitLabel
  const cannotSave = pending || uploadImage.isPending || (isEditing && !form.formState.isDirty)

  const showPart = (part: OptionalPart) => setShownParts((parts) => new Set(parts).add(part))

  const removePart = (part: OptionalPart) => {
    setShownParts((parts) => new Set([...parts].filter((shown) => shown !== part)))
    optionalParts[part].fields.forEach((field) => form.setValue(field, "", { shouldDirty: true }))
  }

  const uploadProductImage = (file: File, onUploaded: (url: string) => void) =>
    uploadImage.mutate(file, { onSuccess: onUploaded })

  const saveProduct = (values: ProductValues) => onSubmit(toNewProduct(values))

  return (
    <Form {...form}>
      <TopBarActions>
        <BackButton to={back.to} label={back.label} />
      </TopBarActions>

      <form id="product-form" onSubmit={form.handleSubmit(saveProduct)} className="mx-auto max-w-4xl space-y-5">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>

        <div className="relative pt-3">
          <div aria-hidden className={blueBackCardClass} />

          <Card className={glassCardClass}>
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent" />
            <div className="relative flex flex-col gap-7 p-5 text-sm sm:p-8">
              <div className="grid gap-x-10 gap-y-7 md:grid-cols-[1fr_14rem]">
                <Part title="Product">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <TextField name="sku" label="SKU" placeholder="GP-1001" required readOnly={isEditing} />
                    <CategoryField savedCategoryId={product?.categoryId} />
                  </div>
                  <TextField name="title" label="Title" placeholder="Growatt 5 kW hybrid inverter" required />
                  <DescriptionField />
                </Part>
                <Part title="Image">
                  <ImageField uploading={uploadImage.isPending} onUpload={uploadProductImage} />
                </Part>
              </div>

              <Part title="Stock and price" divided>
                <div className="grid gap-3 sm:grid-cols-3">
                  <TrackingField savedTracking={product?.trackingType} />
                  <TextField
                    name="warrantyMonths"
                    label="Warranty (months)"
                    placeholder="12"
                    keyboard="numeric"
                    required
                  />
                  <VatRateField />
                  <TextField name="price" label="Price" placeholder="0.00" keyboard="decimal" />
                  <TextField name="cost" label="Cost" placeholder="0.00" keyboard="decimal" />
                </div>
              </Part>

              {shownParts.has("details") && (
                <Part title="Details" divided onRemove={() => removePart("details")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <TextField name="manufacturer" label="Manufacturer" placeholder="Growatt" />
                    <TextField name="countryOfOrigin" label="Country of origin" placeholder="China" />
                    <TextField name="slug" label="Slug" placeholder="solar-inverter-5kw" />
                    <TextField name="documentUrl" label="Document URL" placeholder="https://…" keyboard="url" />
                  </div>
                  <TextField
                    name="additionalInfo"
                    label="Additional info"
                    placeholder="Anything else about this product"
                  />
                </Part>
              )}

              {hiddenParts.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 border-t pt-5">
                  <span className="mr-1 text-muted-foreground">Add more:</span>
                  {hiddenParts.map((part) => (
                    <Button
                      key={part}
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-full border-dashed"
                      onClick={() => showPart(part)}
                    >
                      <PlusIcon />
                      {optionalParts[part].label}
                    </Button>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>

        <div className="flex justify-end">
          <Button type="submit" variant="strong" className="h-10 px-4" disabled={cannotSave}>
            <SaveIcon />
            {saveLabel}
          </Button>
        </div>
      </form>
    </Form>
  )
}

function Part({ title, divided, onRemove, children }: PartProps) {
  return (
    <section className={cn("space-y-3", divided && "border-t pt-6")}>
      <div className="flex h-7 items-center justify-between">
        <h2 className="text-xs text-muted-foreground">{title}</h2>
        {onRemove && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs text-muted-foreground"
            aria-label={`Remove ${title}`}
            onClick={onRemove}
          >
            Remove
          </Button>
        )}
      </div>
      {children}
    </section>
  )
}

function TextField({ name, label, placeholder, required, readOnly, keyboard }: TextFieldProps) {
  const { control } = useFormContext<ProductValues>()

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FieldLabel label={label} required={required} />
          <FormControl>
            <Input
              className={cn(fillable, readOnly && "text-muted-foreground")}
              placeholder={placeholder}
              inputMode={keyboard}
              readOnly={readOnly}
              {...field}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

function DescriptionField() {
  const { control } = useFormContext<ProductValues>()

  return (
    <FormField
      control={control}
      name="description"
      render={({ field }) => (
        <FormItem>
          <FieldLabel label="Description" />
          <FormControl>
            <Textarea className={fillable} rows={3} placeholder="Shown on quotations and invoices" {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

function CategoryField({ savedCategoryId }: { savedCategoryId?: string }) {
  const { control } = useFormContext<ProductValues>()
  const categories = useCategories()

  const choosableCategories =
    categories.data?.filter((category) => !category.isDeleted || category.id === savedCategoryId) ?? []

  return (
    <FormField
      control={control}
      name="categoryId"
      render={({ field }) => (
        <FormItem>
          <FieldLabel label="Category" required />
          <Select value={field.value} onValueChange={field.onChange}>
            <FormControl>
              <SelectTrigger className={cn(fillable, "w-full")}>
                <SelectValue placeholder="Choose a category" />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {choosableCategories.map((category) => (
                <SelectItem key={category.id} value={category.id}>
                  {category.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

function TrackingField({ savedTracking }: { savedTracking?: TrackingType }) {
  const { control } = useFormContext<ProductValues>()
  const tracking = useWatch<ProductValues, "trackingType">({ name: "trackingType" })

  const trackingChanged = savedTracking !== undefined && tracking !== savedTracking

  return (
    <FormField
      control={control}
      name="trackingType"
      render={({ field }) => (
        <FormItem className={cn(trackingChanged && "sm:col-span-3")}>
          <FieldLabel label="Counted by" required />
          <Select value={field.value} onValueChange={field.onChange}>
            <FormControl>
              <SelectTrigger className={cn(fillable, "w-full", trackingChanged && "sm:w-1/3")}>
                <SelectValue />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              <SelectItem value="quantity">Quantity</SelectItem>
              <SelectItem value="serial">Serial number</SelectItem>
            </SelectContent>
          </Select>
          {trackingChanged && <p className="text-xs text-status-open">{trackingChangeWarnings[tracking]}</p>}
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

function VatRateField() {
  const { control } = useFormContext<ProductValues>()
  const { data: settings } = useSettings()

  const vatRateHint =
    settings?.vatMethod === "perProduct"
      ? "Empty: the company's rate. 0: no VAT."
      : "Not used: every product has the company's rate."

  return (
    <FormField
      control={control}
      name="vatRate"
      render={({ field }) => (
        <FormItem>
          <FieldLabel label="Own VAT rate" />
          <div className="relative">
            <FormControl>
              <Input
                className={cn(fillable, "pr-8")}
                inputMode="decimal"
                placeholder={`${settings?.vatRate ?? 18}`}
                {...field}
              />
            </FormControl>
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground">
              %
            </span>
          </div>
          <FormDescription className="text-xs">{vatRateHint}</FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

function ImageField({ uploading, onUpload }: ImageFieldProps) {
  const { control } = useFormContext<ProductValues>()
  const fileInput = useRef<HTMLInputElement>(null)

  return (
    <FormField
      control={control}
      name="imageUrl"
      render={({ field }) => (
        <FormItem>
          <FormLabel className="sr-only">Image</FormLabel>
          {field.value ? (
            <div className="space-y-2">
              <img
                src={field.value}
                alt="Product"
                className="h-44 w-full rounded-lg border bg-background object-contain"
              />
              <Button type="button" variant="ghost" size="sm" className="w-full" onClick={() => field.onChange("")}>
                Remove image
              </Button>
            </div>
          ) : (
            <div
              className={cn(
                fillable,
                "flex h-44 flex-col items-center justify-center gap-3 rounded-lg border border-dashed text-muted-foreground",
              )}
            >
              <ImageIcon className="size-7" />
              <FormControl>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (file) onUpload(file, field.onChange)
                  }}
                />
              </FormControl>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploading}
                onClick={() => fileInput.current?.click()}
              >
                <UploadIcon />
                {uploading ? "Uploading…" : "Upload"}
              </Button>
              <span className="text-xs">JPEG, PNG or WebP</span>
            </div>
          )}
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

function FieldLabel({ label, required }: { label: string; required?: boolean }) {
  return (
    <FormLabel className="text-xs font-normal text-muted-foreground">
      {label}
      {required && <RequiredMark />}
    </FormLabel>
  )
}

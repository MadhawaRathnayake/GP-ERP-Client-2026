import { zodResolver } from "@hookform/resolvers/zod"
import { ClipboardListIcon, PackageIcon, PlusIcon, SaveIcon, SearchIcon, Trash2Icon, UserIcon, UserRoundCheckIcon, XIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { useFieldArray, useForm, useWatch, type UseFormReturn } from "react-hook-form"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { z } from "zod"

import { useMe } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { FormSection, RequiredMark } from "@/components/FormSection"
import { PageLoader } from "@/components/PageLoader"
import { QueryError, SetupNeeded } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, TopBarButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { CustomerPicker } from "@/pages/Customers/CustomerPicker"
import { InvoiceLookup } from "@/pages/MoneyDocuments/Invoices/InvoiceFinder"
import type { InvoicePick } from "@/pages/MoneyDocuments/Invoices/types"
import { ProductPickerDialog } from "@/pages/Products/ProductPicker"
import type { ProductRow } from "@/pages/Products/types"

import { useCreateRepairReceivedNote, useTechnicians } from "./api"
import type { NewRepairReceivedNote, RepairReceivedNote } from "./types"

// A clock a little ahead on this computer isn't a time in the future (the server allows the same).
const CLOCK_SLACK_MS = 5 * 60_000

const itemSchema = z.object({
  // A GP model: its SKU and title are shown, and the server copies its title and category into the note.
  productId: z.string().nullable(),
  sku: z.string().nullable(),
  title: z.string().nullable(),
  // Typed when the item isn't a GP model.
  model: z.string().max(200, "Up to 200 characters"),
  category: z.string().max(100, "Up to 100 characters"),
  serialNumber: z.string().max(100, "Up to 100 characters"),
  accessoriesReceived: z.string().max(1000, "Up to 1,000 characters"),
  // Shown only: the warranty of a unit picked from its invoice.
  warrantyEndsAt: z.string().nullable(),
})

const schema = z
  .object({
    isNonGp: z.boolean(),
    customerId: z.string(),
    // Shown in the customer field when the picked customer isn't in the list (deleted since the sale).
    savedCustomer: z.object({ id: z.string(), code: z.string(), name: z.string() }).nullable(),
    customerName: z.string().max(200, "Up to 200 characters"),
    customerPhone: z.string().max(50, "Up to 50 characters"),
    customerAddress: z.string().max(500, "Up to 500 characters"),
    customerEmail: z.union([z.literal(""), z.email("Not an email address")]),
    // GP item brought in by someone who isn't the customer: who they are (kept in case the claim is questioned).
    hasRequester: z.boolean(),
    requesterName: z.string().max(200, "Up to 200 characters"),
    requesterPhone: z.string().max(50, "Up to 50 characters"),
    requesterAddress: z.string().max(500, "Up to 500 characters"),
    requesterNote: z.string().max(1000, "Up to 1,000 characters"),
    // Set only by picking the item from its invoice (Find the purchase), so it is always a finalized invoice.
    oldInvoiceId: z.number().nullable(),
    oldInvoiceNumber: z.string().nullable(),
    receivedAt: z
      .string()
      .min(1, "Enter when the item came in")
      .refine((value) => new Date(value).getTime() <= Date.now() + CLOCK_SLACK_MS, "It can't be in the future"),
    receivedById: z.string().min(1, "Choose the technician"),
    initialObservations: z.string().max(5000, "Up to 5,000 characters"),
    items: z.array(itemSchema).min(1, "Add the item received").max(50, "Up to 50 items"),
  })
  .superRefine((values, ctx) => {
    // The same rules as the server (repair-received-notes.rules.ts), shown on their fields.
    const problem = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message })
    if (values.isNonGp) {
      if (!values.customerName.trim()) problem(["customerName"], "Type the customer's name")
      if (!values.customerPhone.trim()) problem(["customerPhone"], "Type the customer's phone number")
    } else {
      if (!values.customerId) problem(["customerId"], "Choose the customer, or find the purchase above")
      if (values.hasRequester && !values.requesterName.trim()) problem(["requesterName"], "Type the name of the person who brought it")
    }
    const seen = new Set<string>()
    values.items.forEach((item, index) => {
      if (!item.productId && !item.model.trim() && !item.serialNumber.trim()) {
        problem(["items", index, "model"], "Choose the product, type the model, or enter its serial")
      }
      const serial = item.serialNumber.trim().toUpperCase()
      if (serial && seen.has(serial)) problem(["items", index, "serialNumber"], "This serial is on another item")
      seen.add(serial)
    })
  })

type NoteValues = z.infer<typeof schema>
type ItemValues = NoteValues["items"][number]

const blankItem: ItemValues = {
  productId: null,
  sku: null,
  title: null,
  model: "",
  category: "",
  serialNumber: "",
  accessoriesReceived: "",
  warrantyEndsAt: null,
}

export function CreateRepairReceivedNotePage() {
  const navigate = useNavigate()
  const technicians = useTechnicians()
  const createNote = useCreateRepairReceivedNote()
  const back = { to: "/repair-received-notes", label: "Repair received notes" }

  // A note needs the technician who took the item in: say so before the form, not when saving it.
  if (technicians.isPending || technicians.isError || technicians.data.length === 0) {
    return (
      <div className="space-y-4">
        <TopBarActions>
          <BackButton to={back.to} label={back.label} />
        </TopBarActions>
        {technicians.isPending ? (
          <PageLoader />
        ) : technicians.isError ? (
          <QueryError error={technicians.error} />
        ) : (
          <SetupNeeded blocks="create a repair received note" list="Technician on repair received notes" />
        )}
      </div>
    )
  }

  return (
    <RepairReceivedNoteForm
      title="Create repair received note"
      submitLabel="Create"
      back={back}
      pending={createNote.isPending}
      onSubmit={(note) => createNote.mutate(note, { onSuccess: (created) => navigate(`/repair-received-notes/${created.id}`) })}
    />
  )
}

interface RepairReceivedNoteFormProps {
  title: string
  submitLabel: string
  back: { to: string; label: string }
  pending: boolean
  // Edit passes the saved note; create starts empty.
  note?: RepairReceivedNote
  onSubmit: (note: NewRepairReceivedNote) => void
}

// Shared by the create and edit pages. A GP item is best found from its sale (Find the purchase): that fills the
// customer, the invoice and the item with its serial and warranty. Bought elsewhere, the customer is typed.
export function RepairReceivedNoteForm({ title, submitLabel, back, pending, note, onSubmit }: RepairReceivedNoteFormProps) {
  const { data: me } = useMe()
  const technicians = useTechnicians()
  // The item whose product is being chosen; null while the product picker is closed.
  const [productFor, setProductFor] = useState<number | null>(null)

  const form = useForm<NoteValues>({
    resolver: zodResolver(schema),
    defaultValues: note ? valuesOf(note) : { ...emptyValues(), receivedById: "" },
  })
  const items = useFieldArray({ control: form.control, name: "items" })
  const isNonGp = useWatch({ control: form.control, name: "isNonGp" })
  const oldInvoiceNumber = useWatch({ control: form.control, name: "oldInvoiceNumber" })
  const savedCustomer = useWatch({ control: form.control, name: "savedCustomer" })
  const hasRequester = useWatch({ control: form.control, name: "hasRequester" })
  const itemsError = form.formState.errors.items?.message ?? form.formState.errors.items?.root?.message

  // A technician making a note takes the item in themselves, unless they choose another.
  const myTechnicianId = me && technicians.data?.some((technician) => technician.id === me.id) ? me.id : null
  useEffect(() => {
    if (!note && myTechnicianId && !form.getValues("receivedById")) form.setValue("receivedById", myTechnicianId)
  }, [note, myTechnicianId, form])

  // The item found on its invoice: the note becomes that sale's (customer and invoice), and the item is added, or fills
  // the first item if that is still empty. One note is about one invoice: an item from another needs its own note.
  const pickFromInvoice = ({ invoice, line, unit }: InvoicePick) => {
    const values = form.getValues()
    const hasItems = values.items.some((item) => !isBlank(item))
    if (values.oldInvoiceId !== null && values.oldInvoiceId !== invoice.id && hasItems) {
      toast.error(`This note is for invoice ${values.oldInvoiceNumber}. An item from ${invoice.invoiceNumber} needs a note of its own.`)
      return
    }
    if (unit && values.items.some((item) => item.serialNumber.trim().toUpperCase() === unit.serialNumber.toUpperCase())) {
      toast.error(`${unit.serialNumber} is already on this note`)
      return
    }
    const options = { shouldDirty: true, shouldValidate: form.formState.isSubmitted }
    form.setValue("isNonGp", false, options)
    form.setValue("customerId", invoice.customer.id, options)
    form.setValue("savedCustomer", { id: invoice.customer.id, code: invoice.customer.code, name: invoice.customer.name })
    form.setValue("oldInvoiceId", invoice.id, options)
    form.setValue("oldInvoiceNumber", invoice.invoiceNumber, options)
    // The invoice alone (no products recorded on it): the technician types the item.
    if (!line) {
      toast.success(`Found ${invoice.invoiceNumber} (${invoice.customer.name}): add the item below`)
      return
    }
    const item: ItemValues = {
      ...blankItem,
      productId: line.productId,
      sku: line.product.sku,
      title: line.product.title,
      serialNumber: unit?.serialNumber ?? "",
      warrantyEndsAt: line.warrantyEndsAt,
    }
    const blankIndex = values.items.findIndex(isBlank)
    if (blankIndex === -1) items.append(item)
    else items.update(blankIndex, item)
    toast.success(`Found on ${invoice.invoiceNumber}: ${invoice.customer.name}`)
  }

  const chooseProduct = (product: ProductRow) => {
    if (productFor === null) return
    const item = form.getValues(`items.${productFor}`)
    items.update(productFor, { ...item, productId: product.id, sku: product.sku, title: product.title, model: "", category: "", warrantyEndsAt: null })
    setProductFor(null)
  }

  const submit = (values: NoteValues) => {
    const text = (value: string) => value.trim() || null
    onSubmit({
      isNonGp: values.isNonGp,
      customerId: values.isNonGp ? null : values.customerId,
      customerName: values.isNonGp ? text(values.customerName) : null,
      customerPhone: values.isNonGp ? text(values.customerPhone) : null,
      customerAddress: values.isNonGp ? text(values.customerAddress) : null,
      customerEmail: values.isNonGp ? text(values.customerEmail) : null,
      // A non-GP item's typed customer is the person who brought it.
      ...(values.isNonGp || !values.hasRequester
        ? { requesterName: null, requesterPhone: null, requesterAddress: null, requesterNote: null }
        : {
            requesterName: text(values.requesterName),
            requesterPhone: text(values.requesterPhone),
            requesterAddress: text(values.requesterAddress),
            requesterNote: text(values.requesterNote),
          }),
      // The input shows minutes only: an edit keeps the saved moment unless it was changed.
      receivedAt: note && !form.getFieldState("receivedAt").isDirty ? note.receivedAt : new Date(values.receivedAt).toISOString(),
      oldInvoiceId: values.isNonGp ? null : values.oldInvoiceId,
      receivedById: values.receivedById,
      initialObservations: text(values.initialObservations),
      items: values.items.map((item) => ({
        productId: item.productId,
        model: item.productId ? null : text(item.model),
        category: item.productId ? null : text(item.category),
        serialNumber: text(item.serialNumber),
        accessoriesReceived: text(item.accessoriesReceived),
      })),
    })
  }

  return (
    <Form {...form}>
      <TopBarActions>
        <BackButton to={back.to} label={back.label} />
        {/* The top bar is outside the <form>; the `form` attribute ties the button to it. */}
        <TopBarButton
          tone="main"
          type="submit"
          form="repair-received-note-form"
          icon={SaveIcon}
          label={pending ? "Saving…" : submitLabel}
          disabled={pending || (note !== undefined && !form.formState.isDirty)}
        />
      </TopBarActions>

      <form id="repair-received-note-form" onSubmit={form.handleSubmit(submit)} className="mx-auto max-w-6xl space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <Card className="gap-0 divide-y py-0 shadow-card">
          <FormSection
            title="Find the purchase"
            description="Scan or type the serial, or a number from the customer's invoice. Advanced search finds it from the customer, product, date or amount."
            icon={SearchIcon}
            tone="blue"
          >
            <div className="sm:col-span-2 lg:col-span-3">
              <InvoiceLookup onPick={pickFromInvoice} />
            </div>
          </FormSection>

          <FormSection
            title="Customer"
            description="A Gunda Power sale is picked; an item bought elsewhere (non-GP) has its customer typed."
            icon={UserIcon}
            tone="teal"
          >
            <FormField
              control={form.control}
              name="isNonGp"
              render={({ field }) => (
                <FormItem className="flex items-center gap-2 sm:col-span-2 lg:col-span-3">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={(checked) => {
                        field.onChange(checked === true)
                        // A non-GP item wasn't sold on a Gunda Power invoice.
                        if (checked === true) {
                          form.setValue("oldInvoiceId", null)
                          form.setValue("oldInvoiceNumber", null)
                        }
                      }}
                    />
                  </FormControl>
                  <FormLabel>Bought elsewhere (non-GP)</FormLabel>
                </FormItem>
              )}
            />
            {isNonGp ? (
              <>
                <FormField
                  control={form.control}
                  name="customerName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Name
                        <RequiredMark />
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. Nimal Perera" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="customerPhone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Phone
                        <RequiredMark />
                      </FormLabel>
                      <FormControl>
                        <Input inputMode="tel" placeholder="e.g. 0771234567" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="customerEmail"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email</FormLabel>
                      <FormControl>
                        <Input inputMode="email" placeholder="e.g. nimal@example.com" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="customerAddress"
                  render={({ field }) => (
                    <FormItem className="sm:col-span-2 lg:col-span-3">
                      <FormLabel>Address</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. 12, Temple Road, Maharagama" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </>
            ) : (
              <>
                <FormField
                  control={form.control}
                  name="customerId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Customer
                        <RequiredMark />
                      </FormLabel>
                      <FormControl>
                        <CustomerPicker
                          value={field.value}
                          onChange={(id) => {
                            field.onChange(id)
                            // The invoice found is another customer's sale now.
                            if (id !== form.getValues("savedCustomer")?.id) {
                              form.setValue("oldInvoiceId", null)
                              form.setValue("oldInvoiceNumber", null)
                            }
                          }}
                          saved={savedCustomer ?? undefined}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormItem>
                  <FormLabel>Invoice</FormLabel>
                  {oldInvoiceNumber ? (
                    <div className="flex h-9 items-center gap-2">
                      <span className="font-mono text-sm">{oldInvoiceNumber}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Remove the invoice"
                        onClick={() => {
                          form.setValue("oldInvoiceId", null, { shouldDirty: true })
                          form.setValue("oldInvoiceNumber", null, { shouldDirty: true })
                        }}
                      >
                        <XIcon />
                      </Button>
                    </div>
                  ) : (
                    <p className="flex h-9 items-center text-sm text-muted-foreground">Set by finding the purchase</p>
                  )}
                </FormItem>
              </>
            )}
          </FormSection>

          {!isNonGp && (
            <FormSection
              title="Brought in by"
              description="When the person bringing the item isn't the customer (e.g. the homeowner of a dealer's sale). Their details are kept with the note."
              icon={UserRoundCheckIcon}
              tone="rose"
            >
              <FormField
                control={form.control}
                name="hasRequester"
                render={({ field }) => (
                  <FormItem className="flex items-center gap-2 sm:col-span-2 lg:col-span-3">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
                    </FormControl>
                    <FormLabel>Someone other than the customer brought it in</FormLabel>
                  </FormItem>
                )}
              />
              {hasRequester && (
                <>
                  <FormField
                    control={form.control}
                    name="requesterName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          Name
                          <RequiredMark />
                        </FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. Kamal Silva" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="requesterPhone"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Phone</FormLabel>
                        <FormControl>
                          <Input inputMode="tel" placeholder="e.g. 0771234567" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="requesterAddress"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Address</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. 45, Lake Road, Kandy" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="requesterNote"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-2 lg:col-span-3">
                        <FormLabel>Note</FormLabel>
                        <FormControl>
                          <Textarea rows={2} placeholder="e.g. Homeowner of the installation; NIC 901234567V shown" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </>
              )}
            </FormSection>
          )}

          <FormSection title="Receipt" description="When the item came in and who took it." icon={ClipboardListIcon} tone="amber">
            <FormField
              control={form.control}
              name="receivedAt"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Received
                    <RequiredMark />
                  </FormLabel>
                  <FormControl>
                    <Input type="datetime-local" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="receivedById"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Received by
                    <RequiredMark />
                  </FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder={technicians.isPending ? "Loading…" : "Choose the technician"} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {/* The saved technician stays choosable even if no longer in the list. */}
                      {note && !technicians.data?.some((technician) => technician.id === note.receivedById) && (
                        <SelectItem value={note.receivedById}>{note.receivedBy.name}</SelectItem>
                      )}
                      {technicians.data?.map((technician) => (
                        <SelectItem key={technician.id} value={technician.id}>
                          {technician.name}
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
              name="initialObservations"
              render={({ field }) => (
                <FormItem className="sm:col-span-2 lg:col-span-3">
                  <FormLabel>Initial observations</FormLabel>
                  <FormControl>
                    <Textarea rows={3} placeholder="e.g. No display, fan noisy, casing scratched (one per line)" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </FormSection>

          <section className="space-y-4 p-5">
            <div className="flex items-start gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-chart-5/15 text-chart-5">
                <PackageIcon className="size-4" />
              </span>
              <div>
                <h2 className="font-medium">Items received</h2>
                <p className="text-xs text-muted-foreground">
                  A serial Gunda Power sold must be one of the purchase found above; it is linked to its unit when
                  saved, which sets the product.
                </p>
              </div>
            </div>
            {items.fields.map((item, index) => (
              <ItemRow
                key={item.id}
                index={index}
                form={form}
                onChooseProduct={() => setProductFor(index)}
                onRemove={items.fields.length > 1 ? () => items.remove(index) : undefined}
              />
            ))}
            {itemsError && <p className="text-sm text-destructive">{itemsError}</p>}
            <Button type="button" variant="soft" className="w-full" onClick={() => items.append(blankItem)}>
              <PlusIcon />
              Add another item
            </Button>
            <ProductPickerDialog
              open={productFor !== null}
              onOpenChange={(open) => !open && setProductFor(null)}
              addedIds={[]}
              onAdd={chooseProduct}
              title="Choose the product"
              actionLabel="Choose"
            />
          </section>
        </Card>
      </form>
    </Form>
  )
}

interface ItemRowProps {
  index: number
  form: UseFormReturn<NoteValues>
  onChooseProduct: () => void
  // Absent on the only item: a note has at least one.
  onRemove?: () => void
}

// One item: the GP product (chosen) or its model and category (typed), its serial and what came with it.
function ItemRow({ index, form, onChooseProduct, onRemove }: ItemRowProps) {
  const format = useFormat()
  const item = useWatch({ control: form.control, name: `items.${index}` })

  return (
    <div className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]">
      {item.productId ? (
        <div className="space-y-1 sm:col-span-2 lg:col-span-1">
          <p className="text-sm font-medium">Product</p>
          <div className="flex items-start gap-2">
            <div className="min-w-0">
              <p className="text-sm font-medium">{item.sku}</p>
              <p className="text-sm">{item.title}</p>
              {item.warrantyEndsAt && <p className="text-xs text-muted-foreground">Warranty until {format.date(item.warrantyEndsAt)}</p>}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Type the model instead"
              onClick={() => form.setValue(`items.${index}`, { ...item, productId: null, sku: null, title: null, warrantyEndsAt: null }, { shouldDirty: true })}
            >
              <XIcon />
            </Button>
          </div>
        </div>
      ) : (
        <>
          <FormField
            control={form.control}
            name={`items.${index}.model`}
            render={({ field }) => (
              <FormItem>
                <FormLabel>Model</FormLabel>
                <div className="flex gap-2">
                  <FormControl>
                    <Input placeholder="e.g. Huawei SUN2000-5KTL" {...field} />
                  </FormControl>
                  <Button type="button" variant="soft" onClick={onChooseProduct}>
                    GP product
                  </Button>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name={`items.${index}.category`}
            render={({ field }) => (
              <FormItem>
                <FormLabel>Category</FormLabel>
                <FormControl>
                  <Input placeholder="e.g. Inverter" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </>
      )}
      <FormField
        control={form.control}
        name={`items.${index}.serialNumber`}
        render={({ field }) => (
          <FormItem>
            <FormLabel>Serial number</FormLabel>
            <FormControl>
              <Input className="font-mono" placeholder="e.g. 2630107340749715" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name={`items.${index}.accessoriesReceived`}
        render={({ field }) => (
          <FormItem className={item.productId ? "lg:col-span-1" : "sm:col-span-2 lg:col-span-1"}>
            <FormLabel>Accessories received</FormLabel>
            <FormControl>
              <Input placeholder="e.g. WiFi dongle, power cable" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <div className="flex items-end justify-end">
        {onRemove && (
          <Button type="button" variant="ghost" size="icon" className="text-destructive" aria-label={`Remove item ${index + 1}`} onClick={onRemove}>
            <Trash2Icon />
          </Button>
        )}
      </div>
    </div>
  )
}

const isBlank = (item: ItemValues) => !item.productId && !item.model.trim() && !item.serialNumber.trim() && !item.accessoriesReceived.trim()

// A moment as a datetime-local input shows it: "2026-12-07T09:30", on this computer's clock.
function localDateTime(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function emptyValues(): NoteValues {
  return {
    isNonGp: false,
    customerId: "",
    savedCustomer: null,
    customerName: "",
    customerPhone: "",
    customerAddress: "",
    customerEmail: "",
    hasRequester: false,
    requesterName: "",
    requesterPhone: "",
    requesterAddress: "",
    requesterNote: "",
    oldInvoiceId: null,
    oldInvoiceNumber: null,
    receivedAt: localDateTime(new Date()),
    receivedById: "",
    initialObservations: "",
    items: [blankItem],
  }
}

function valuesOf(note: RepairReceivedNote): NoteValues {
  return {
    isNonGp: note.isNonGp,
    customerId: note.customerId ?? "",
    savedCustomer: note.customer && { id: note.customer.id, code: note.customer.code, name: note.customer.name },
    customerName: note.customerName ?? "",
    customerPhone: note.customerPhone ?? "",
    customerAddress: note.customerAddress ?? "",
    customerEmail: note.customerEmail ?? "",
    hasRequester: note.requesterName !== null,
    requesterName: note.requesterName ?? "",
    requesterPhone: note.requesterPhone ?? "",
    requesterAddress: note.requesterAddress ?? "",
    requesterNote: note.requesterNote ?? "",
    oldInvoiceId: note.oldInvoiceId,
    oldInvoiceNumber: note.oldInvoiceNumber,
    receivedAt: localDateTime(new Date(note.receivedAt)),
    receivedById: note.receivedById,
    initialObservations: note.initialObservations ?? "",
    items: note.items.map((item) => ({
      productId: item.productId,
      sku: item.product?.sku ?? null,
      title: item.product?.title ?? null,
      model: item.productId ? "" : item.model,
      category: item.productId ? "" : (item.category ?? ""),
      serialNumber: item.serialNumber ?? "",
      accessoriesReceived: item.accessoriesReceived ?? "",
      warrantyEndsAt: item.serialItem?.warrantyEndsAt ?? null,
    })),
  }
}

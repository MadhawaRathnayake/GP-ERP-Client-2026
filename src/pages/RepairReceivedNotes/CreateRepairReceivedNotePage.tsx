import { zodResolver } from "@hookform/resolvers/zod"
import { CheckIcon, PlusIcon, SaveIcon, SearchIcon, XIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { useFieldArray, useForm, useWatch, type UseFormReturn } from "react-hook-form"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { z } from "zod"
import { useMe } from "@/app/auth"
import { useFormat } from "@/app/settings"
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
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { fillable } from "@/pages/MoneyDocuments/lineForm"
import { company } from "@/pages/MoneyDocuments/PurchaseOrders/types"
import { CustomerPicker } from "@/pages/Customers/CustomerPicker"
import { InvoiceLookup } from "@/pages/MoneyDocuments/Invoices/InvoiceFinder"
import type { InvoicePick } from "@/pages/MoneyDocuments/Invoices/types"
import { ProductPickerDialog } from "@/pages/Products/ProductPicker"
import type { ProductRow } from "@/pages/Products/types"
import { useCreateRepairReceivedNote, useTechnicians } from "./api"
import type { NewRepairReceivedNote, RepairReceivedNote } from "./types"

const backCardClass = "absolute inset-x-0 top-0 h-14 overflow-hidden rounded-2xl shadow-md shadow-primary/20"

const backCardFadeClass = "h-full bg-linear-to-r from-transparent via-card/35 to-card/70"

const glassCardClass =
  "relative gap-0 overflow-hidden border-white/60 bg-card/75 py-0 shadow-2xl shadow-primary/15 inset-shadow-sm inset-shadow-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-card/70 dark:shadow-black/40 dark:inset-shadow-white/10"

const glassEdgeClass =
  "pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent"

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
  // Picked from the invoice found (Find the purchase): it goes with that invoice when either is removed.
  fromInvoice: z.boolean(),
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
  fromInvoice: false,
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
      onSubmit={(note) => createNote.mutate(note, { onSuccess: (created) => navigate(`/repair-received-notes/${created.id}`, { replace: true }) })}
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
  const customerId = useWatch({ control: form.control, name: "customerId" })
  const customerName = useWatch({ control: form.control, name: "customerName" })
  const customerPhone = useWatch({ control: form.control, name: "customerPhone" })
  const receivedById = useWatch({ control: form.control, name: "receivedById" })
  const itemValues = useWatch({ control: form.control, name: "items" })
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
      fromInvoice: true,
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

  // A note is about one invoice: removing the invoice or any item found on it removes the invoice and all its items.
  const clearPurchase = () => {
    const kept = form.getValues("items").filter((item) => !item.fromInvoice)
    items.replace(kept.length > 0 ? kept : [blankItem])
    form.setValue("oldInvoiceId", null, { shouldDirty: true })
    form.setValue("oldInvoiceNumber", null, { shouldDirty: true })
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

  // The required details, in the order the form asks for them; the first one missing is highlighted.
  const customerDone = isNonGp ? customerName.trim() !== "" && customerPhone.trim() !== "" : customerId !== ""
  const steps = [
    { label: "Customer", done: customerDone },
    { label: "Received by", done: receivedById !== "" },
    { label: "Item", done: itemValues.some((item) => !isBlank(item)) },
  ]
  const next = steps.find((step) => !step.done)?.label
  const saveDisabled = pending || (note !== undefined && !form.formState.isDirty)

  // A GP sale is picked; an item bought elsewhere has its customer typed. Switching drops what belongs to the other.
  const setNonGp = (value: boolean) => {
    form.setValue("isNonGp", value, { shouldDirty: true })
    if (value && form.getValues("oldInvoiceId") !== null) clearPurchase()
  }

  return (
    <Form {...form}>
      <TopBarActions>
        <BackButton to={back.to} label={back.label} />
        {/* The top bar is outside the <form>; the `form` attribute ties the button to it. */}
        <TopBarButton tone="main" type="submit" form="repair-received-note-form" icon={SaveIcon} label={pending ? "Saving…" : submitLabel} disabled={saveDisabled} />
      </TopBarActions>

      <form id="repair-received-note-form" onSubmit={form.handleSubmit(submit)} className="mx-auto max-w-6xl space-y-5">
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

        {/* The quickest start for a GP item: its sale fills the customer, the invoice and the item. */}
        {!isNonGp && (
          <div className="space-y-2 rounded-xl border-[1.5px] border-dashed border-primary/50 bg-primary/5 p-4">
            <p className="flex items-center gap-2 font-semibold">
              <SearchIcon className="size-4 text-primary" />
              Find the purchase
            </p>
            <p className="text-xs text-muted-foreground">
              Scan or type the serial, or a number from the customer&apos;s invoice. Advanced search finds it from the customer, product, date or amount.
            </p>
            <InvoiceLookup onPick={pickFromInvoice} />
          </div>
        )}

        <div className="relative pt-3">
          <div aria-hidden className={cn(backCardClass, "bg-primary")}>
            <div className={backCardFadeClass} />
          </div>

          <Card className={glassCardClass}>
            <div className={glassEdgeClass} />
            <div className="flex flex-col gap-7 p-5 text-sm sm:p-8">
              {/* Letterhead: the logo and company on the left, the note's details on the right, as on the printed note. */}
              <div className="flex flex-col gap-6 sm:flex-row sm:justify-between">
                <div className="space-y-4">
                  <img src="/document-logo.png" alt="Gunda Power" className="w-48 sm:w-56" />
                  <address className="text-xs leading-relaxed not-italic text-muted-foreground">
                    {company.map((line) => (
                      <span key={line} className="block">
                        {line}
                      </span>
                    ))}
                  </address>
                </div>
                <div className="w-full sm:w-96">
                  <h2 className="mb-3 text-base font-semibold tracking-widest">REPAIR RECEIVED NOTE</h2>
                  <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2">
                    <dt className="text-muted-foreground">RRN No.</dt>
                    <dd className={cn("text-right", !note && "text-muted-foreground")}>{note?.repairReceivedNoteNumber ?? "Given when saved"}</dd>
                    <dt className="text-muted-foreground">
                      Received
                      <RequiredMark />
                    </dt>
                    <dd>
                      <FormField
                        control={form.control}
                        name="receivedAt"
                        render={({ field }) => (
                          <FormItem>
                            <FormControl>
                              <Input type="datetime-local" aria-label="Received" className={fillable} {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </dd>
                    <dt className="text-muted-foreground">
                      Received by
                      <RequiredMark />
                    </dt>
                    <dd>
                      <FormField
                        control={form.control}
                        name="receivedById"
                        render={({ field }) => (
                          <FormItem>
                            <Select value={field.value} onValueChange={field.onChange}>
                              <FormControl>
                                <SelectTrigger aria-label="Received by" className={cn(fillable, "w-full")}>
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
                    </dd>
                    <dt className="text-muted-foreground">Invoice No.</dt>
                    <dd className="flex items-center justify-end gap-1">
                      {oldInvoiceNumber ? (
                        <>
                          <span className="font-mono">{oldInvoiceNumber}</span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-7"
                            aria-label="Remove the invoice and its items"
                            onClick={clearPurchase}
                          >
                            <XIcon />
                          </Button>
                        </>
                      ) : (
                        <span className="text-muted-foreground">{isNonGp ? "None (non-GP)" : "Set by finding the purchase"}</span>
                      )}
                    </dd>
                  </dl>
                </div>
              </div>

              {/* The customer on the left, who brought it in on the right. */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-3 rounded-lg border-[1.5px] border-foreground/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">
                      Customer
                      <RequiredMark />
                    </p>
                    <div className="flex rounded-md border p-0.5 text-xs" role="group" aria-label="Where it was bought">
                      {[
                        { label: "Gunda Power sale", value: false },
                        { label: "Bought elsewhere", value: true },
                      ].map((option) => (
                        <button
                          key={option.label}
                          type="button"
                          aria-pressed={isNonGp === option.value}
                          onClick={() => setNonGp(option.value)}
                          className={cn("rounded px-2.5 py-1 font-medium", isNonGp === option.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {isNonGp ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <TextField form={form} name="customerName" label="Name" required placeholder="e.g. Nimal Perera" />
                      <TextField form={form} name="customerPhone" label="Phone" required inputMode="tel" placeholder="e.g. 0771234567" />
                      <TextField form={form} name="customerEmail" label="Email" inputMode="email" placeholder="e.g. nimal@example.com" />
                      <TextField form={form} name="customerAddress" label="Address" placeholder="e.g. 12, Temple Road, Maharagama" />
                    </div>
                  ) : (
                    <FormField
                      control={form.control}
                      name="customerId"
                      render={({ field }) => (
                        <FormItem>
                          <FormControl>
                            <CustomerPicker
                              value={field.value}
                              onChange={(id) => {
                                field.onChange(id)
                                // The invoice found is another customer's sale now.
                                if (id !== form.getValues("savedCustomer")?.id && form.getValues("oldInvoiceId") !== null) clearPurchase()
                              }}
                              saved={savedCustomer ?? undefined}
                              className={fillable}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}
                </div>

                <div className="space-y-3 rounded-lg border-[1.5px] border-foreground/70 p-4">
                  <p className="font-semibold">Brought In By</p>
                  {isNonGp ? (
                    <p className="text-muted-foreground">The customer above.</p>
                  ) : (
                    <>
                      <FormField
                        control={form.control}
                        name="hasRequester"
                        render={({ field }) => (
                          <FormItem className="flex items-center gap-2">
                            <FormControl>
                              <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
                            </FormControl>
                            <FormLabel className="font-normal">Someone other than the customer (e.g. a dealer&apos;s end user)</FormLabel>
                          </FormItem>
                        )}
                      />
                      {hasRequester && (
                        <div className="grid gap-3 sm:grid-cols-2">
                          <TextField form={form} name="requesterName" label="Name" required placeholder="e.g. Kamal Silva" />
                          <TextField form={form} name="requesterPhone" label="Phone" inputMode="tel" placeholder="e.g. 0771234567" />
                          <TextField form={form} name="requesterAddress" label="Address" placeholder="e.g. 45, Lake Road, Kandy" />
                          <TextField form={form} name="requesterNote" label="Note" placeholder="e.g. NIC 901234567V shown" />
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* The items, as the printed note lists them. */}
              <div>
                <div className="overflow-x-auto">
                  <Table className="min-w-[52rem]">
                    <TableHeader className="bg-muted/50">
                      <TableRow>
                        <TableHead className="w-10 text-center">#</TableHead>
                        <TableHead>Item</TableHead>
                        <TableHead>Serial number</TableHead>
                        <TableHead>Accessories received</TableHead>
                        <TableHead />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.fields.map((item, index) => (
                        <ItemRow
                          key={item.id}
                          index={index}
                          form={form}
                          onChooseProduct={() => setProductFor(index)}
                          // A note keeps one item: the last one is emptied instead.
                          onRemove={() =>
                            form.getValues(`items.${index}.fromInvoice`)
                              ? clearPurchase()
                              : items.fields.length > 1
                                ? items.remove(index)
                                : items.update(index, blankItem)
                          }
                        />
                      ))}
                    </TableBody>
                  </Table>
                </div>
                {itemsError && <p className="mt-2 text-sm text-destructive">{itemsError}</p>}
                <button
                  type="button"
                  onClick={() => items.append(blankItem)}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-primary/50 bg-primary/5 px-5 py-3 font-medium text-primary transition-colors hover:bg-primary/10"
                >
                  <PlusIcon className="size-4" />
                  Add another item
                </button>
                <p className="mt-2 text-xs text-muted-foreground">
                  A serial Gunda Power sold must be one of the purchase found above; it is linked to its unit when saved, which sets the product.
                </p>
                <ProductPickerDialog
                  open={productFor !== null}
                  onOpenChange={(open) => !open && setProductFor(null)}
                  addedIds={[]}
                  onAdd={chooseProduct}
                  title="Choose the product"
                  actionLabel="Choose"
                />
              </div>

              <FormField
                control={form.control}
                name="initialObservations"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="font-semibold">Initial Observations</FormLabel>
                    <FormControl>
                      <Textarea rows={3} placeholder="e.g. No display, fan noisy, casing scratched (one per line)" className={fillable} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </Card>
        </div>

        {/* Also in the top bar: here it's where someone filling the form from top to bottom ends up. */}
        <div className="flex justify-end">
          <Button type="submit" variant="positive" size="lg" disabled={saveDisabled}>
            <SaveIcon />
            {pending ? "Saving…" : submitLabel === "Create" ? "Create repair received note" : submitLabel}
          </Button>
        </div>
      </form>
    </Form>
  )
}

type TextName = "customerName" | "customerPhone" | "customerEmail" | "customerAddress" | "requesterName" | "requesterPhone" | "requesterAddress" | "requesterNote"

// A labelled text box of the customer or brought-in-by details.
function TextField({
  form,
  name,
  label,
  required,
  placeholder,
  inputMode,
}: {
  form: UseFormReturn<NoteValues>
  name: TextName
  label: string
  required?: boolean
  placeholder: string
  inputMode?: "tel" | "email"
}) {
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>
            {label}
            {required && <RequiredMark />}
          </FormLabel>
          <FormControl>
            <Input inputMode={inputMode} placeholder={placeholder} className={fillable} {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

interface ItemRowProps {
  index: number
  form: UseFormReturn<NoteValues>
  onChooseProduct: () => void
  onRemove: () => void
}

// One item: the GP product (chosen) or its model and category (typed), its serial and what came with it.
function ItemRow({ index, form, onChooseProduct, onRemove }: ItemRowProps) {
  const format = useFormat()
  const item = useWatch({ control: form.control, name: `items.${index}` })

  return (
    <TableRow className="align-top [&>td]:py-3">
      <TableCell className="pt-5 text-center text-muted-foreground">{index + 1}</TableCell>
      <TableCell className="min-w-72 whitespace-normal">
        {item.productId ? (
          <div className="min-w-0">
            <p className="font-medium">{item.title}</p>
            <p className="font-mono text-xs text-muted-foreground">{item.sku}</p>
            {item.warrantyEndsAt && <p className="text-xs text-muted-foreground">Warranty until {format.date(item.warrantyEndsAt)}</p>}
            {item.fromInvoice && <p className="text-xs text-muted-foreground">From the invoice found</p>}
          </div>
        ) : (
          <div className="space-y-2">
            <FormField
              control={form.control}
              name={`items.${index}.model`}
              render={({ field }) => (
                <FormItem>
                  <div className="flex gap-2">
                    <FormControl>
                      <Input aria-label="Model" placeholder="Model, e.g. Huawei SUN2000-5KTL" className={fillable} {...field} />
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
                  <FormControl>
                    <Input aria-label="Category" placeholder="Category, e.g. Inverter" className={fillable} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        )}
      </TableCell>
      <TableCell>
        <FormField
          control={form.control}
          name={`items.${index}.serialNumber`}
          render={({ field }) => (
            <FormItem>
              <FormControl>
                <Input aria-label="Serial number" className={cn(fillable, "font-mono")} placeholder="e.g. 2630107340749715" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </TableCell>
      <TableCell>
        <FormField
          control={form.control}
          name={`items.${index}.accessoriesReceived`}
          render={({ field }) => (
            <FormItem>
              <FormControl>
                <Input aria-label="Accessories received" placeholder="e.g. WiFi dongle, power cable" className={fillable} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </TableCell>
      <TableCell className="pt-3.5">
        <Button type="button" variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" aria-label={`Remove item ${index + 1}`} onClick={onRemove}>
          <XIcon />
        </Button>
      </TableCell>
    </TableRow>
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
      fromInvoice: note.oldInvoiceId !== null && item.productId !== null,
    })),
  }
}

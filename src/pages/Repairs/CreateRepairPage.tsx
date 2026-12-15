import { zodResolver } from "@hookform/resolvers/zod"
import { BanknoteIcon, ClipboardListIcon, ListChecksIcon, PackageIcon, PlusIcon, SaveIcon, Trash2Icon, WrenchIcon, XIcon } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { useFieldArray, useForm, useWatch } from "react-hook-form"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { z } from "zod"

import { useCan, useMe } from "@/app/auth"
import { useSettings } from "@/app/settings"
import { FormSection, RequiredMark } from "@/components/FormSection"
import { PageLoader } from "@/components/PageLoader"
import { QueryError, SetupNeeded } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, TopBarButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { WarehouseSelect } from "@/components/WarehouseSelect"
import { useWarehouses } from "@/pages/Admin/api"
import { useProducts } from "@/pages/Products/api"
import { ProductPickerDialog, ProductThumbnail } from "@/pages/Products/ProductPicker"
import type { ProductRow } from "@/pages/Products/types"
import { optionalAmount } from "@/pages/MoneyDocuments/lineForm"
import { useRepairReceivedNote } from "@/pages/RepairReceivedNotes/api"
import { canCreateRepair, customerNameOf } from "@/pages/RepairReceivedNotes/types"

import { useCreateRepair, useRepairTechnicians } from "./api"
import { repairTypeOptions, type Repair, type RepairFields } from "./types"

// Where spare parts usually come from (plan §5.3); the technician can pick another warehouse per part.
const PARTS_WAREHOUSE = "Replacement"

const schema = z.object({
  reportDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the date of the report"),
  technicianId: z.string().min(1, "Choose the technician"),
  errorDescription: z.string().max(5000, "Up to 5,000 characters"),
  repairTypes: z.array(z.string()).max(30, "Up to 30 types of repair"),
  serviceCharge: optionalAmount,
  parts: z
    .array(
      z.object({
        productId: z.string(),
        sku: z.string(),
        title: z.string(),
        // Units already scanned for this part (edit only): they come off if its warehouse changes or it gets fewer.
        scanned: z.number(),
        warehouseId: z
          .number()
          .nullable()
          .refine((id): boolean => id !== null, "Choose the warehouse"),
        quantity: z.string().regex(/^[1-9]\d{0,3}$/, "Whole number, 1 or more"),
      }),
    )
    .max(100, "Up to 100 parts"),
})

type RepairValues = z.infer<typeof schema>

// What the form shows of the repair received note it repairs.
export interface NoteInfo {
  repairReceivedNoteNumber: string
  isNonGp: boolean
  customerName: string
  items: { model: string; serialNumber: string | null }[]
  initialObservations: string | null
}

// Opened from a repair received note confirmed for repair (?repairReceivedNoteId=), by its Create repair button.
export function CreateRepairPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const noteId = searchParams.get("repairReceivedNoteId") ?? ""
  const note = useRepairReceivedNote(noteId)
  const technicians = useRepairTechnicians()
  const createRepair = useCreateRepair()
  const back = noteId
    ? { to: `/repair-received-notes/${noteId}`, label: note.data?.repairReceivedNoteNumber ?? "Repair received note" }
    : { to: "/repairs", label: "Repairs" }

  // Say why before showing a form the server would refuse.
  const blocked = (() => {
    if (!noteId) return <p className="text-sm text-muted-foreground">A repair is made from its repair received note: open the note and use Create repair.</p>
    if (note.isPending || technicians.isPending) return <PageLoader />
    if (note.isError) return <QueryError error={note.error} />
    if (technicians.isError) return <QueryError error={technicians.error} />
    if (note.data.repair) {
      return (
        <p className="text-sm text-muted-foreground">
          {note.data.repairReceivedNoteNumber} already has repair{" "}
          <Link to={`/repairs/${note.data.repair.id}`} className="font-mono text-primary hover:underline">
            {note.data.repair.repairNumber}
          </Link>
          . A note has one repair: a cancelled one is reopened, not made again.
        </p>
      )
    }
    if (!canCreateRepair(note.data.status)) {
      return <p className="text-sm text-muted-foreground">A repair is made once the note&apos;s repair is confirmed (Confirm Repair).</p>
    }
    if (technicians.data.length === 0) return <SetupNeeded blocks="create a repair" list="Technician on repair received notes" />
    return null
  })()

  if (blocked || !note.data) {
    return (
      <div className="space-y-4">
        <TopBarActions>
          <BackButton to={back.to} label={back.label} />
        </TopBarActions>
        {blocked}
      </div>
    )
  }

  const saved = note.data
  return (
    <RepairForm
      title={`Create repair for ${saved.repairReceivedNoteNumber}`}
      submitLabel="Create"
      back={back}
      pending={createRepair.isPending}
      note={{ ...saved, customerName: customerNameOf(saved) }}
      // The technician who took the item in is the first guess; the note's observations start the error description.
      suggested={{ technicianId: saved.receivedById, errorDescription: saved.initialObservations ?? "" }}
      onSubmit={(fields) =>
        createRepair.mutate({ ...fields, repairReceivedNoteId: saved.id }, { onSuccess: (created) => navigate(`/repairs/${created.id}`) })
      }
    />
  )
}

interface RepairFormProps {
  title: string
  submitLabel: string
  back: { to: string; label: string }
  pending: boolean
  note: NoteInfo
  // Edit passes the saved repair; create starts from the suggestions.
  repair?: Repair
  suggested?: { technicianId: string; errorDescription: string }
  onSubmit: (fields: RepairFields) => void
}

// Shared by the create and edit pages. Saving holds the parts for the repair (committed: still on hand, no longer for
// sale); completing the repair takes them out of their warehouses.
export function RepairForm({ title, submitLabel, back, pending, note, repair, suggested, onSubmit }: RepairFormProps) {
  const { data: me } = useMe()
  const can = useCan()
  // A non-GP item repaired for no charge needs REPAIRS.NO_CHARGE (the server checks it too, plan D27); keeping a charge
  // that is already 0 isn't making it free.
  const mayChargeNothing = !note.isNonGp || can("REPAIRS.NO_CHARGE") || repair?.serviceCharge === 0
  const { data: settings } = useSettings()
  const technicians = useRepairTechnicians()
  const products = useProducts()
  const { data: warehouses } = useWarehouses()
  const [pickerOpen, setPickerOpen] = useState(false)

  const form = useForm<RepairValues>({
    resolver: zodResolver(schema),
    defaultValues: repair
      ? valuesOf(repair)
      : {
          // Today in the company's timezone.
          reportDate: new Date().toLocaleDateString("en-CA", { timeZone: settings?.timezone }),
          technicianId: "",
          errorDescription: suggested?.errorDescription ?? "",
          repairTypes: [],
          serviceCharge: "",
          parts: [],
        },
  })
  const parts = useFieldArray({ control: form.control, name: "parts" })
  const partValues = useWatch({ control: form.control, name: "parts" })

  // A technician making the repair does it themselves; otherwise the one who took the item in, if still a technician.
  const isTechnician = (id: string | undefined) => id !== undefined && technicians.data?.some((technician) => technician.id === id)
  const firstTechnician = isTechnician(me?.id) ? me!.id : isTechnician(suggested?.technicianId) ? suggested!.technicianId : null
  useEffect(() => {
    if (!repair && firstTechnician && !form.getValues("technicianId")) form.setValue("technicianId", firstTechnician)
  }, [repair, firstTechnician, form])

  const productsById = useMemo(() => new Map(products.data?.map((product) => [product.id, product])), [products.data])
  // What a warehouse can give now: on hand − reserved on transfers. The server checks again when saving.
  const freeIn = (productId: string, warehouseId: number | null) => {
    const level = productsById.get(productId)?.stockOnHand.find((each) => each.warehouseId === warehouseId)
    return level ? level.onHand - level.reserved : 0
  }
  const partsWarehouseId = warehouses?.find((warehouse) => !warehouse.isDeleted && warehouse.name === PARTS_WAREHOUSE)?.id ?? null

  // A product appears once; change its quantity instead of adding it again.
  const addPart = (product: ProductRow) => {
    if (partValues.some((part) => part.productId === product.id)) return
    parts.append({ productId: product.id, sku: product.sku, title: product.title, scanned: 0, warehouseId: partsWarehouseId, quantity: "1" })
  }

  const submit = (values: RepairValues) => {
    if (!mayChargeNothing && values.serviceCharge !== "" && Number(values.serviceCharge) === 0) {
      form.setError("serviceCharge", { message: "A non-GP item can't be repaired for no charge: enter the charge, or ask someone allowed to" })
      return
    }
    onSubmit({
      reportDate: values.reportDate,
      technicianId: values.technicianId,
      errorDescription: values.errorDescription.trim() || null,
      repairTypes: values.repairTypes,
      serviceCharge: values.serviceCharge === "" ? null : Number(values.serviceCharge),
      // warehouseId is checked by the schema.
      parts: values.parts.map((part) => ({ productId: part.productId, warehouseId: part.warehouseId!, quantity: Number(part.quantity) })),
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
          form="repair-form"
          icon={SaveIcon}
          label={pending ? "Saving…" : submitLabel}
          disabled={pending || (repair !== undefined && !form.formState.isDirty)}
        />
      </TopBarActions>

      <form id="repair-form" onSubmit={form.handleSubmit(submit)} className="mx-auto max-w-6xl space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <Card className="gap-0 divide-y py-0 shadow-card">
          <FormSection title="Item received" description={`From repair received note ${note.repairReceivedNoteNumber}.`} icon={ClipboardListIcon} tone="violet">
            <div className="space-y-1 text-sm">
              <p className="text-muted-foreground">Customer</p>
              <p className="font-medium">{note.customerName}</p>
            </div>
            <div className="space-y-1 text-sm sm:col-span-1 lg:col-span-2">
              <p className="text-muted-foreground">Items</p>
              <ul className="space-y-0.5">
                {note.items.map((item, index) => (
                  <li key={index}>
                    {item.model}
                    {item.serialNumber && <span className="ml-2 font-mono text-xs text-muted-foreground">{item.serialNumber}</span>}
                  </li>
                ))}
              </ul>
            </div>
            {note.initialObservations && (
              <div className="space-y-1 text-sm sm:col-span-2 lg:col-span-3">
                <p className="text-muted-foreground">Initial observations</p>
                <p className="whitespace-pre-line">{note.initialObservations}</p>
              </div>
            )}
          </FormSection>

          <FormSection title="Repair" description="Who did the repair, and what was wrong." icon={WrenchIcon} tone="blue">
            <FormField
              control={form.control}
              name="reportDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Report date
                    <RequiredMark />
                  </FormLabel>
                  <FormControl>
                    <Input type="date" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="technicianId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Technician
                    <RequiredMark />
                  </FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Choose the technician" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {/* A saved technician no longer in the list still shows by name. */}
                      {repair && !isTechnician(repair.technicianId) && <SelectItem value={repair.technicianId}>{repair.technician.name}</SelectItem>}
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
              name="errorDescription"
              render={({ field }) => (
                <FormItem className="sm:col-span-2 lg:col-span-3">
                  <FormLabel>Error description</FormLabel>
                  <FormControl>
                    <Textarea rows={3} placeholder="e.g. No output on phase 2; relay board burnt" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </FormSection>

          <FormSection title="Types of repair" description="What was done. Pick the kind of item for its usual repairs, or type another." icon={ListChecksIcon} tone="amber">
            <FormField
              control={form.control}
              name="repairTypes"
              render={({ field }) => (
                <FormItem className="sm:col-span-2 lg:col-span-3">
                  <RepairTypesPicker value={field.value} onChange={field.onChange} items={note.items} />
                  <FormMessage />
                </FormItem>
              )}
            />
          </FormSection>

          <FormSection
            title="Service charge"
            description={
              mayChargeNothing
                ? "Without VAT. Needed to complete the repair: enter 0 when there is no charge."
                : "Without VAT. Needed to complete the repair. A non-GP item is repaired for no charge only by someone allowed to."
            }
            icon={BanknoteIcon}
            tone="teal"
          >
            <FormField
              control={form.control}
              name="serviceCharge"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Service charge</FormLabel>
                  <FormControl>
                    <Input inputMode="decimal" placeholder="e.g. 4500.00" {...field} />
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
                <h2 className="font-medium">Spare parts</h2>
                <p className="text-xs text-muted-foreground">
                  Held for this repair when it is saved (no longer for sale), and taken out of their warehouse when it is completed.
                </p>
              </div>
            </div>
            {parts.fields.length === 0 ? (
              <p className="text-sm text-muted-foreground">No spare parts added.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>Image</TableHead>
                    <TableHead>From warehouse</TableHead>
                    <TableHead className="text-right">Free there</TableHead>
                    <TableHead>Quantity</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {parts.fields.map((part, index) => (
                    <TableRow key={part.id}>
                      <TableCell className="max-w-72 align-top whitespace-normal">
                        <span className="block font-medium">{part.sku}</span>
                        <span className="block text-sm">{part.title}</span>
                        {part.scanned > 0 && (
                          <span className="block text-xs text-muted-foreground">
                            {part.scanned} unit(s) scanned: another warehouse or a lower quantity takes them off
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="align-top">
                        <ProductThumbnail src={productsById.get(part.productId)?.imageUrl ?? null} alt={part.title} />
                      </TableCell>
                      <TableCell className="align-top">
                        <FormField
                          control={form.control}
                          name={`parts.${index}.warehouseId`}
                          render={({ field }) => (
                            <FormItem>
                              <FormControl>
                                <WarehouseSelect value={field.value} onChange={field.onChange} className="w-44" />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </TableCell>
                      <TableCell className="text-right align-top tabular-nums">
                        {partValues[index]?.warehouseId == null ? "—" : freeIn(part.productId, partValues[index].warehouseId)}
                      </TableCell>
                      <TableCell className="align-top">
                        <FormField
                          control={form.control}
                          name={`parts.${index}.quantity`}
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
                      <TableCell className="align-top">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="text-destructive"
                          aria-label={`Remove ${part.sku}`}
                          onClick={() => parts.remove(index)}
                        >
                          <Trash2Icon />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {form.formState.errors.parts?.root?.message && <p className="text-sm text-destructive">{form.formState.errors.parts.root.message}</p>}
            <Button type="button" className="w-full" onClick={() => setPickerOpen(true)}>
              <PlusIcon />
              Add spare parts
            </Button>
            <ProductPickerDialog open={pickerOpen} onOpenChange={setPickerOpen} addedIds={partValues.map((part) => part.productId)} onAdd={addPart} />
          </section>
        </Card>
      </form>
    </Form>
  )
}

// The types of repair as chips: the usual ones of a kind of item, toggled on and off, and any other typed in.
function RepairTypesPicker({ value, onChange, items }: { value: string[]; onChange: (types: string[]) => void; items: NoteInfo["items"] }) {
  const [kind, setKind] = useState(() => guessKind(items))
  const [other, setOther] = useState("")
  const has = (type: string) => value.some((each) => each.toLowerCase() === type.toLowerCase())
  const toggle = (type: string) => onChange(has(type) ? value.filter((each) => each.toLowerCase() !== type.toLowerCase()) : [...value, type])
  const addOther = () => {
    const type = other.trim().slice(0, 100)
    if (type && !has(type)) onChange([...value, type])
    setOther("")
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="repair-kind">Kind of item</Label>
          <Select value={kind} onValueChange={setKind}>
            <SelectTrigger id="repair-kind" className="w-full">
              <SelectValue placeholder="Choose the kind of item" />
            </SelectTrigger>
            <SelectContent>
              {Object.keys(repairTypeOptions).map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5 lg:col-span-2">
          <Label htmlFor="repair-other">Other type of repair</Label>
          <div className="flex gap-2">
            <Input
              id="repair-other"
              value={other}
              maxLength={100}
              placeholder="e.g. Cooling fan replaced"
              onChange={(event) => setOther(event.target.value)}
              onKeyDown={(event) => {
                // Enter adds the type instead of submitting the form.
                if (event.key === "Enter") {
                  event.preventDefault()
                  addOther()
                }
              }}
            />
            <Button type="button" variant="soft" disabled={!other.trim()} onClick={addOther}>
              Add
            </Button>
          </div>
        </div>
      </div>
      {kind && (
        <div className="flex flex-wrap gap-2">
          {repairTypeOptions[kind]?.map((type) => (
            <Button key={type} type="button" size="sm" variant={has(type) ? "default" : "outline"} aria-pressed={has(type)} onClick={() => toggle(type)}>
              {type}
            </Button>
          ))}
        </div>
      )}
      <div className="space-y-1.5">
        <p className="text-sm text-muted-foreground">{value.length === 0 ? "No types of repair chosen yet." : "Chosen:"}</p>
        {value.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {value.map((type) => (
              <li key={type} className="flex items-center gap-1 rounded-md bg-chart-3/15 py-1 pr-1 pl-2.5 text-sm">
                {type}
                <button type="button" className="rounded p-0.5 hover:bg-chart-3/25" aria-label={`Remove ${type}`} onClick={() => toggle(type)}>
                  <XIcon className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

// The kind of item whose name (or its brand, the first word) is in an item's model, if any.
function guessKind(items: NoteInfo["items"]) {
  const text = items.map((item) => item.model.toLowerCase()).join(" ")
  return Object.keys(repairTypeOptions).find((name) => text.includes(name.toLowerCase()) || text.includes(name.split(" ")[0]!.toLowerCase())) ?? ""
}

function valuesOf(repair: Repair): RepairValues {
  return {
    reportDate: repair.reportDate,
    technicianId: repair.technicianId,
    errorDescription: repair.errorDescription ?? "",
    repairTypes: repair.repairTypes,
    serviceCharge: repair.serviceCharge === null ? "" : String(repair.serviceCharge),
    parts: repair.parts.map((part) => ({
      productId: part.productId,
      sku: part.product.sku,
      title: part.product.title,
      scanned: part.units.length,
      warehouseId: part.warehouseId,
      quantity: String(part.quantity),
    })),
  }
}

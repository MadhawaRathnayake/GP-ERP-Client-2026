import { zodResolver } from "@hookform/resolvers/zod"
import { CheckIcon, PlusIcon, SaveIcon, XIcon } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { useFieldArray, useForm, useWatch } from "react-hook-form"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { z } from "zod"
import { useCan, useMe } from "@/app/auth"
import { useSettings } from "@/app/settings"
import { RequiredMark } from "@/components/FormSection"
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
import { cn } from "@/lib/utils"
import { fillable, optionalAmount, plainAmount, withCommas } from "@/pages/MoneyDocuments/lineForm"
import { company } from "@/pages/MoneyDocuments/PurchaseOrders/types"
import { useRepairReceivedNote } from "@/pages/RepairReceivedNotes/api"
import { canCreateRepair, customerNameOf } from "@/pages/RepairReceivedNotes/types"
import { useCreateRepair, useRepairTechnicians } from "./api"
import { repairTypeOptions, type Repair, type RepairFields } from "./types"

const backCardClass = "absolute inset-x-0 top-0 h-14 overflow-hidden rounded-2xl shadow-md shadow-primary/20"

const backCardFadeClass = "h-full bg-linear-to-r from-transparent via-card/35 to-card/70"

const glassCardClass =
  "relative gap-0 overflow-hidden border-white/60 bg-card/75 py-0 shadow-2xl shadow-primary/15 inset-shadow-sm inset-shadow-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-card/70 dark:shadow-black/40 dark:inset-shadow-white/10"

const glassEdgeClass =
  "pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent"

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
        createRepair.mutate({ ...fields, repairReceivedNoteId: saved.id }, { onSuccess: (created) => navigate(`/repairs/${created.id}`, { replace: true }) })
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

  // The required details, in the order the form asks for them; the first one missing is highlighted.
  const reportDate = useWatch({ control: form.control, name: "reportDate" })
  const technicianId = useWatch({ control: form.control, name: "technicianId" })
  const steps = [
    { label: "Report date", done: reportDate !== "" },
    { label: "Technician", done: technicianId !== "" },
  ]
  const next = steps.find((step) => !step.done)?.label
  const saveDisabled = pending || (repair !== undefined && !form.formState.isDirty)

  return (
    <Form {...form}>
      <TopBarActions>
        <BackButton to={back.to} label={back.label} />
        {/* The top bar is outside the <form>; the `form` attribute ties the button to it. */}
        <TopBarButton tone="main" type="submit" form="repair-form" icon={SaveIcon} label={pending ? "Saving…" : submitLabel} disabled={saveDisabled} />
      </TopBarActions>

      <form id="repair-form" onSubmit={form.handleSubmit(submit)} className="mx-auto max-w-6xl space-y-5">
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
              {/* Letterhead: the logo and company on the left, the report's details on the right, as on the printed report. */}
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
                <div className="w-full space-y-4 sm:w-96">
                  <div>
                    <h2 className="mb-3 text-base font-semibold tracking-widest">REPAIR REPORT</h2>
                    <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2">
                      <dt className="text-muted-foreground">Repair No.</dt>
                      <dd className={cn("text-right", !repair && "text-muted-foreground")}>{repair?.repairNumber ?? "Given when saved"}</dd>
                      <dt className="text-muted-foreground">RRN No.</dt>
                      <dd className="text-right">{note.repairReceivedNoteNumber}</dd>
                      <dt className="text-muted-foreground">
                        Report date
                        <RequiredMark />
                      </dt>
                      <dd>
                        <FormField
                          control={form.control}
                          name="reportDate"
                          render={({ field }) => (
                            <FormItem>
                              <FormControl>
                                <Input type="date" aria-label="Report date" className={fillable} {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </dd>
                      <dt className="text-muted-foreground">
                        Technician
                        <RequiredMark />
                      </dt>
                      <dd>
                        <FormField
                          control={form.control}
                          name="technicianId"
                          render={({ field }) => (
                            <FormItem>
                              <Select value={field.value} onValueChange={field.onChange}>
                                <FormControl>
                                  <SelectTrigger aria-label="Technician" className={cn(fillable, "w-full")}>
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
                      </dd>
                    </dl>
                  </div>
                  <div className="rounded-md border border-foreground/60 px-3 py-2.5 text-xs leading-relaxed">
                    <p className="mb-1 font-semibold">Customer Details</p>
                    <p className="font-medium">{note.customerName}</p>
                    {note.isNonGp && <p className="text-muted-foreground">Bought elsewhere (non-GP)</p>}
                  </div>
                </div>
              </div>

              {/* The items received, as the note lists them. */}
              <div className="space-y-2">
                <p className="font-semibold">Product Details</p>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[28rem] border text-xs">
                    <thead className="border-b bg-muted/50 font-semibold">
                      <tr className="[&>th]:border-r [&>th]:px-2 [&>th]:py-2 [&>th]:text-left [&>th]:last:border-r-0">
                        <th className="w-10 text-center!">#</th>
                        <th>Model</th>
                        <th>Serial Number</th>
                      </tr>
                    </thead>
                    <tbody>
                      {note.items.map((item, index) => (
                        <tr key={index} className="border-b last:border-b-0 [&>td]:border-r [&>td]:px-2 [&>td]:py-2 [&>td]:last:border-r-0">
                          <td className="text-center">{index + 1}</td>
                          <td>{item.model}</td>
                          <td className="font-mono">{item.serialNumber ?? "N/A"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {note.initialObservations && (
                  <p className="text-xs whitespace-pre-line text-muted-foreground">
                    <span className="font-medium text-foreground">Initial observations: </span>
                    {note.initialObservations}
                  </p>
                )}
              </div>

              {/* What was found and what was done. */}
              <div className="space-y-5">
                <p className="font-semibold">Diagnosis &amp; Action</p>
                <FormField
                  control={form.control}
                  name="errorDescription"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Error description</FormLabel>
                      <FormControl>
                        <Textarea rows={3} placeholder="e.g. No output on phase 2; relay board burnt" className={fillable} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="repairTypes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Types of repair</FormLabel>
                      <RepairTypesPicker value={field.value} onChange={field.onChange} items={note.items} />
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* Held for this repair when saved (no longer for sale), taken out of their warehouse when it is completed. */}
              <div>
                <p className="mb-1 font-semibold">Spare Parts</p>
                <p className="mb-3 text-xs text-muted-foreground">
                  Held for this repair when it is saved (no longer for sale), and taken out of their warehouse when it is completed.
                </p>
                {parts.fields.length > 0 && (
                  <div className="overflow-x-auto">
                    <Table className="min-w-[48rem]">
                      <TableHeader className="bg-muted/50">
                        <TableRow>
                          <TableHead className="w-10 text-center">#</TableHead>
                          <TableHead>Item description</TableHead>
                          <TableHead className="text-center">Image</TableHead>
                          <TableHead>From warehouse</TableHead>
                          <TableHead className="text-right">Free there</TableHead>
                          <TableHead>Qty</TableHead>
                          <TableHead />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {parts.fields.map((part, index) => (
                          <TableRow key={part.id} className="align-top [&>td]:py-3">
                            <TableCell className="pt-5 text-center text-muted-foreground">{index + 1}</TableCell>
                            <TableCell className="max-w-72 pt-4 whitespace-normal">
                              <p className="font-medium">{part.title}</p>
                              <p className="font-mono text-xs text-muted-foreground">{part.sku}</p>
                              {part.scanned > 0 && (
                                <p className="text-xs text-muted-foreground">{part.scanned} unit(s) scanned: another warehouse or a lower quantity takes them off</p>
                              )}
                            </TableCell>
                            <TableCell>
                              <span className="flex justify-center">
                                <ProductThumbnail src={productsById.get(part.productId)?.imageUrl ?? null} alt={part.title} />
                              </span>
                            </TableCell>
                            <TableCell>
                              <FormField
                                control={form.control}
                                name={`parts.${index}.warehouseId`}
                                render={({ field }) => (
                                  <FormItem>
                                    <FormControl>
                                      <WarehouseSelect value={field.value} onChange={field.onChange} className={cn(fillable, "w-44")} />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            </TableCell>
                            <TableCell className="pt-5 text-right tabular-nums">
                              {partValues[index]?.warehouseId == null ? "—" : freeIn(part.productId, partValues[index].warehouseId)}
                            </TableCell>
                            <TableCell>
                              <FormField
                                control={form.control}
                                name={`parts.${index}.quantity`}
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
                                  </FormItem>
                                )}
                              />
                            </TableCell>
                            <TableCell className="pt-3.5">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="text-muted-foreground hover:text-destructive"
                                aria-label={`Remove ${part.sku}`}
                                onClick={() => parts.remove(index)}
                              >
                                <XIcon />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
                {form.formState.errors.parts?.root?.message && <p className="mt-2 text-sm text-destructive">{form.formState.errors.parts.root.message}</p>}
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-primary/50 bg-primary/5 px-5 py-3 font-medium text-primary transition-colors hover:bg-primary/10"
                >
                  <PlusIcon className="size-4" />
                  Add spare parts
                </button>
                <ProductPickerDialog open={pickerOpen} onOpenChange={setPickerOpen} addedIds={partValues.map((part) => part.productId)} onAdd={addPart} />
              </div>

              {/* The charge at the foot, as on the printed report. */}
              <FormField
                control={form.control}
                name="serviceCharge"
                render={({ field }) => (
                  <FormItem className="ml-auto w-full max-w-xs">
                    <FormLabel className="justify-end font-semibold">Service charge (without VAT)</FormLabel>
                    <FormControl>
                      <Input
                        inputMode="decimal"
                        placeholder="e.g. 4,500.00"
                        className={cn(fillable, "text-right text-base")}
                        {...field}
                        // The form keeps the plain amount; the box shows it with commas.
                        value={withCommas(field.value)}
                        onChange={(event) => field.onChange(plainAmount(event.target.value))}
                        onFocus={(event) => event.currentTarget.select()}
                      />
                    </FormControl>
                    <p className="text-right text-xs text-muted-foreground">
                      {mayChargeNothing
                        ? "Needed to complete the repair: enter 0 when there is no charge."
                        : "Needed to complete the repair. A non-GP item is repaired for no charge only by someone allowed to."}
                    </p>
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
            {pending ? "Saving…" : submitLabel === "Create" ? "Create repair" : submitLabel}
          </Button>
        </div>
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

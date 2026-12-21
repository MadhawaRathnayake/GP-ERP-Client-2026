import { zodResolver } from "@hookform/resolvers/zod"
import { CheckIcon, PlusIcon, SaveIcon, SearchIcon, XIcon } from "lucide-react"
import { Fragment, useState, type ComponentProps, type ReactNode } from "react"
import { useFieldArray, useForm, useWatch, type UseFormReturn } from "react-hook-form"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { z } from "zod"
import { company } from "@/app/company"
import { useFormat } from "@/app/settings"
import { RequiredMark } from "@/components/FormSection"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, TopBarButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { newRequestKey } from "@/lib/http"
import { CustomerPicker } from "@/pages/Customers/CustomerPicker"
import { fillable } from "@/pages/MoneyDocuments/lineForm"
import { InvoiceLookup } from "@/pages/MoneyDocuments/Invoices/InvoiceFinder"
import type { InvoicePick } from "@/pages/MoneyDocuments/Invoices/types"
import { ProductPickerDialog } from "@/pages/Products/ProductPicker"
import type { ProductRow } from "@/pages/Products/types"
import { useCreateTroubleshoot } from "./api"
import { gridPhaseLabels, gridSystemLabels, knownErrorCodes, localDay, pad, type NewTroubleshoot, type Troubleshoot } from "./types"

const text = (max: number) => z.string().max(max, `Up to ${max.toLocaleString()} characters`)

// A moment as a datetime-local input shows it: "2026-12-09T09:30", on this computer's clock.
function localDateTime(date: Date) {
  return `${localDay(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

const fromTriState = (value: "unknown" | "yes" | "no") => (value === "unknown" ? null : value === "yes")

const toTriState = (value: boolean | null) => (value === null ? "unknown" : value ? "yes" : "no")

// What the server takes: blanks as null, and only the customer fields of the kind of unit.
function bodyOf(values: TroubleshootValues, reportedAt: string): NewTroubleshoot {
  const optional = (value: string) => value.trim() || null
  return {
    isNonGp: values.isNonGp,
    customerId: values.isNonGp ? null : values.customerId,
    customerName: values.isNonGp ? optional(values.customerName) : null,
    customerPhone: values.isNonGp ? optional(values.customerPhone) : null,
    customerEmail: values.isNonGp ? optional(values.customerEmail) : null,
    oldInvoiceId: values.isNonGp ? null : values.oldInvoiceId,
    serialNumber: optional(values.serialNumber),
    productId: values.productId,
    model: values.productId ? null : optional(values.model),
    reportedAt,
    installationDate: values.installationDate,
    installerName: values.installerName.trim(),
    distributorName: values.distributorName.trim(),
    country: values.country.trim(),
    city: values.city.trim(),
    gridStandard: optional(values.gridStandard),
    softwareVersion: optional(values.softwareVersion),
    dcInsulationOk: fromTriState(values.dcInsulation),
    errorDisplay: optional(values.errorDisplay),
    errorCode: optional(values.errorCode),
    errorMessage: optional(values.errorMessage),
    ledPower: values.ledPower,
    ledOperation: values.ledOperation,
    ledAlarm: values.ledAlarm,
    displayOn: values.display === "unknown" ? null : values.display === "on",
    acVoltageL1: optional(values.acVoltageL1),
    acVoltageL2: optional(values.acVoltageL2),
    acVoltageL3: optional(values.acVoltageL3),
    acVoltageNPe: optional(values.acVoltageNPe),
    gridPhase: values.gridPhase || null,
    gridSystem: values.gridSystem || null,
    pvVoltageDc1: optional(values.pvVoltageDc1),
    pvVoltageDc2: optional(values.pvVoltageDc2),
    pvVoltageDc3: optional(values.pvVoltageDc3),
    pvVoltageDc4: optional(values.pvVoltageDc4),
    batteryVoltage: optional(values.batteryVoltage),
    batteryCellVoltages: values.batteryCells.map((cell) => ({ cell: cell.cell.trim(), voltage: cell.voltage.trim() })),
    technicianName: optional(values.technicianName),
    technicianPhone: optional(values.technicianPhone),
    technicianEmail: optional(values.technicianEmail),
    installerComments: values.installerComments.map((comment) => comment.text.trim()).filter(Boolean),
    endUserName: optional(values.endUserName),
    endUserPhone: optional(values.endUserPhone),
    endUserEmail: optional(values.endUserEmail),
  }
}

function emptyValues(): TroubleshootValues {
  return {
    isNonGp: false,
    customerId: "",
    savedCustomer: null,
    customerName: "",
    customerPhone: "",
    customerEmail: "",
    oldInvoiceId: null,
    oldInvoiceNumber: null,
    productId: null,
    sku: null,
    title: null,
    warrantyEndsAt: null,
    model: "",
    serialNumber: "",
    softwareVersion: "",
    dcInsulation: "unknown",
    reportedAt: localDateTime(new Date()),
    installationDate: "",
    installerName: "",
    // The server's default too: Gunda Power distributes what it sells.
    distributorName: company.distributorName,
    country: "Sri Lanka",
    city: "",
    gridStandard: "",
    errorDisplay: "",
    errorCode: "",
    errorMessage: "",
    ledPower: false,
    ledOperation: false,
    ledAlarm: false,
    display: "unknown",
    acVoltageL1: "",
    acVoltageL2: "",
    acVoltageL3: "",
    acVoltageNPe: "",
    gridPhase: "",
    gridSystem: "",
    pvVoltageDc1: "",
    pvVoltageDc2: "",
    pvVoltageDc3: "",
    pvVoltageDc4: "",
    batteryVoltage: "",
    batteryCells: [],
    technicianName: "",
    technicianPhone: "",
    technicianEmail: "",
    endUserName: "",
    endUserPhone: "",
    endUserEmail: "",
    installerComments: [{ text: "" }],
  }
}

function valuesOf(troubleshoot: Troubleshoot): TroubleshootValues {
  const text = (value: string | null) => value ?? ""
  return {
    isNonGp: troubleshoot.isNonGp,
    customerId: troubleshoot.customerId ?? "",
    savedCustomer: troubleshoot.customer && { id: troubleshoot.customer.id, code: troubleshoot.customer.code, name: troubleshoot.customer.name },
    customerName: text(troubleshoot.customerName),
    customerPhone: text(troubleshoot.customerPhone),
    customerEmail: text(troubleshoot.customerEmail),
    oldInvoiceId: troubleshoot.oldInvoiceId,
    oldInvoiceNumber: troubleshoot.oldInvoiceNumber,
    productId: troubleshoot.productId,
    sku: troubleshoot.product?.sku ?? null,
    title: troubleshoot.product?.title ?? null,
    warrantyEndsAt: null,
    // A product's title is copied into the model: only a typed model is shown as one.
    model: troubleshoot.productId ? "" : troubleshoot.model,
    serialNumber: text(troubleshoot.serialNumber),
    softwareVersion: text(troubleshoot.softwareVersion),
    dcInsulation: toTriState(troubleshoot.dcInsulationOk),
    reportedAt: localDateTime(new Date(troubleshoot.reportedAt)),
    installationDate: troubleshoot.installationDate,
    installerName: troubleshoot.installerName,
    distributorName: troubleshoot.distributorName,
    country: troubleshoot.country,
    city: troubleshoot.city,
    gridStandard: text(troubleshoot.gridStandard),
    errorDisplay: text(troubleshoot.errorDisplay),
    errorCode: text(troubleshoot.errorCode),
    errorMessage: text(troubleshoot.errorMessage),
    ledPower: troubleshoot.ledPower,
    ledOperation: troubleshoot.ledOperation,
    ledAlarm: troubleshoot.ledAlarm,
    display: troubleshoot.displayOn === null ? "unknown" : troubleshoot.displayOn ? "on" : "off",
    acVoltageL1: text(troubleshoot.acVoltageL1),
    acVoltageL2: text(troubleshoot.acVoltageL2),
    acVoltageL3: text(troubleshoot.acVoltageL3),
    acVoltageNPe: text(troubleshoot.acVoltageNPe),
    gridPhase: troubleshoot.gridPhase ?? "",
    gridSystem: troubleshoot.gridSystem ?? "",
    pvVoltageDc1: text(troubleshoot.pvVoltageDc1),
    pvVoltageDc2: text(troubleshoot.pvVoltageDc2),
    pvVoltageDc3: text(troubleshoot.pvVoltageDc3),
    pvVoltageDc4: text(troubleshoot.pvVoltageDc4),
    batteryVoltage: text(troubleshoot.batteryVoltage),
    batteryCells: troubleshoot.batteryCellVoltages,
    technicianName: text(troubleshoot.technicianName),
    technicianPhone: text(troubleshoot.technicianPhone),
    technicianEmail: text(troubleshoot.technicianEmail),
    endUserName: text(troubleshoot.endUserName),
    endUserPhone: text(troubleshoot.endUserPhone),
    endUserEmail: text(troubleshoot.endUserEmail),
    installerComments: troubleshoot.installerComments.length > 0 ? troubleshoot.installerComments.map((comment) => ({ text: comment })) : [{ text: "" }],
  }
}

const backCardClass = "absolute inset-x-0 top-0 h-14 overflow-hidden rounded-2xl shadow-md shadow-primary/20"
const backCardFadeClass = "h-full bg-linear-to-r from-transparent via-card/35 to-card/70"
const glassCardClass =
  "relative gap-0 overflow-hidden border-white/60 bg-card/75 py-0 shadow-2xl shadow-primary/15 inset-shadow-sm inset-shadow-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-card/70 dark:shadow-black/40 dark:inset-shadow-white/10"
const glassEdgeClass =
  "pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent"

// A clock a little ahead on this computer isn't a time in the future (the server allows the same).
const CLOCK_SLACK_MS = 5 * 60_000
// What the server keeps (troubleshoots.schema.ts).
const MAX_COMMENTS = 5
const MAX_BATTERY_CELLS = 32
const optionalEmail = z.union([z.literal(""), z.email("Not an email address")])
// A check nobody made is left unknown, not saved as a "no".
const triState = z.enum(["unknown", "yes", "no"])

const schema = z
  .object({
    isNonGp: z.boolean(),
    customerId: z.string(),
    // Shown in the customer field when the picked customer isn't in the list (deleted since the sale).
    savedCustomer: z.object({ id: z.string(), code: z.string(), name: z.string() }).nullable(),
    customerName: text(200),
    customerPhone: text(50),
    customerEmail: optionalEmail,
    // Set only by finding the purchase, so it is always a finalized invoice.
    oldInvoiceId: z.number().nullable(),
    oldInvoiceNumber: z.string().nullable(),
    // A GP model: its SKU and title are shown, and the server copies the title into the model.
    productId: z.string().nullable(),
    sku: z.string().nullable(),
    title: z.string().nullable(),
    // Shown only: the warranty of a unit found on its invoice.
    warrantyEndsAt: z.string().nullable(),
    model: text(200),
    serialNumber: text(100),
    softwareVersion: text(100),
    dcInsulation: triState,
    reportedAt: z
      .string()
      .min(1, "Enter when the fault was reported")
      .refine((value) => new Date(value).getTime() <= Date.now() + CLOCK_SLACK_MS, "It can't be in the future"),
    installationDate: z
      .string()
      .min(1, "Enter when the unit was installed")
      .refine((value) => value <= localDay(new Date()), "It can't be in the future"),
    installerName: text(200).trim().min(1, "Type the installer company"),
    distributorName: text(200).trim().min(1, "Type the distributor"),
    country: text(100).trim().min(1, "Type the country"),
    city: text(100).trim().min(1, "Type the city"),
    gridStandard: text(100),
    errorDisplay: text(500),
    errorCode: text(100),
    errorMessage: text(1000),
    ledPower: z.boolean(),
    ledOperation: z.boolean(),
    ledAlarm: z.boolean(),
    display: z.enum(["unknown", "on", "off"]),
    acVoltageL1: text(50),
    acVoltageL2: text(50),
    acVoltageL3: text(50),
    acVoltageNPe: text(50),
    gridPhase: z.enum(["", "single", "three"]),
    gridSystem: z.enum(["", "TT", "TN", "IT"]),
    pvVoltageDc1: text(50),
    pvVoltageDc2: text(50),
    pvVoltageDc3: text(50),
    pvVoltageDc4: text(50),
    batteryVoltage: text(50),
    batteryCells: z
      .array(z.object({ cell: text(20).trim().min(1, "Type the cell"), voltage: text(20).trim().min(1, "Type its voltage") }))
      .max(MAX_BATTERY_CELLS, `Up to ${MAX_BATTERY_CELLS} cells`),
    technicianName: text(200),
    technicianPhone: text(50),
    technicianEmail: optionalEmail,
    endUserName: text(200),
    endUserPhone: text(50),
    endUserEmail: optionalEmail,
    // Objects, as useFieldArray needs; empty ones aren't saved.
    installerComments: z.array(z.object({ text: text(1000) })).max(MAX_COMMENTS),
  })
  .superRefine((values, ctx) => {
    // The same rules as the server (troubleshoots.rules.ts), shown on their fields.
    const problem = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message })
    if (values.isNonGp) {
      if (!values.customerName.trim()) problem("customerName", "Type the customer's name")
      if (!values.customerPhone.trim()) problem("customerPhone", "Type the customer's phone number")
    } else {
      if (!values.customerId) problem("customerId", "Choose the customer, or find the purchase above")
      if (!values.serialNumber.trim()) problem("serialNumber", "Type the faulty unit's serial number")
    }
    if (!values.productId && !values.model.trim()) problem("model", "Choose the GP product, or type the model")
  })

type TroubleshootValues = z.infer<typeof schema>

interface TroubleshootFormProps {
  title: string
  submitLabel: string
  back: { to: string; label: string }
  pending: boolean
  troubleshoot?: Troubleshoot
  onSubmit: (troubleshoot: NewTroubleshoot) => void
}

// The form fields that hold text, by path (also inside the battery cells).
type TextPath =
  | { [K in keyof TroubleshootValues]: TroubleshootValues[K] extends string ? K : never }[keyof TroubleshootValues]
  | `batteryCells.${number}.cell`
  | `batteryCells.${number}.voltage`

interface TextFieldProps extends Pick<ComponentProps<typeof Input>, "placeholder" | "inputMode"> {
  form: UseFormReturn<TroubleshootValues>
  name: TextPath
  label: string
  required?: boolean
  // In a row whose meaning is plain (battery cells): the label is for screen readers only.
  hideLabel?: boolean
  // A serial number: shown in a fixed-width font, so look-alike characters are told apart.
  mono?: boolean
  // The field's place in the section's grid, e.g. "lg:col-span-2".
  className?: string
}

type ChoicePath = "dcInsulation" | "display" | "gridPhase" | "gridSystem"

export function CreateTroubleshootPage() {
  const navigate = useNavigate()
  const [requestKey] = useState(newRequestKey)
  const createTroubleshoot = useCreateTroubleshoot(requestKey)

  return (
    <TroubleshootForm
      title="Create troubleshoot"
      submitLabel="Create"
      back={{ to: "/troubleshoots", label: "Troubleshoots" }}
      pending={createTroubleshoot.isPending}
      onSubmit={(troubleshoot) => createTroubleshoot.mutate(troubleshoot, { onSuccess: (created) => navigate(`/troubleshoots/${created.id}`, { replace: true }) })}
    />
  )
}

// Shared by the create and edit pages: the fault report the manufacturer needs (the sections of the old
// troubleShootForm.js). A GP unit is best found from its sale (Find the purchase), which fills the customer, the invoice
// and the unit; bought elsewhere (non-GP), the customer is typed.
export function TroubleshootForm({ title, submitLabel, back, pending, troubleshoot, onSubmit }: TroubleshootFormProps) {
  const format = useFormat()
  const [choosingProduct, setChoosingProduct] = useState(false)

  const form = useForm<TroubleshootValues>({
    resolver: zodResolver(schema),
    defaultValues: troubleshoot ? valuesOf(troubleshoot) : emptyValues(),
  })

  const comments = useFieldArray({ control: form.control, name: "installerComments" })

  const cells = useFieldArray({ control: form.control, name: "batteryCells" })

  const [isNonGp, savedCustomer, oldInvoiceNumber, productId, sku, productTitle, warrantyEndsAt] = useWatch({
    control: form.control,
    name: ["isNonGp", "savedCustomer", "oldInvoiceNumber", "productId", "sku", "title", "warrantyEndsAt"],
  })

  const fieldOptions = { shouldDirty: true, shouldValidate: form.formState.isSubmitted }

  const clearInvoice = () => {
    form.setValue("oldInvoiceId", null, fieldOptions)
    form.setValue("oldInvoiceNumber", null, fieldOptions)
  }

  const clearProduct = () => {
    form.setValue("productId", null, fieldOptions)
    form.setValue("sku", null)
    form.setValue("title", null)
    form.setValue("warrantyEndsAt", null)
  }

  // The unit found on its invoice: the claim becomes that sale's (customer and invoice), with the unit's product and
  // serial. An invoice with no product lines (imported with its header only) leaves the unit to be typed.
  const pickFromInvoice = ({ invoice, line, unit }: InvoicePick) => {
    form.setValue("isNonGp", false, fieldOptions)
    form.setValue("customerId", invoice.customer.id, fieldOptions)
    form.setValue("savedCustomer", { id: invoice.customer.id, code: invoice.customer.code, name: invoice.customer.name })
    form.setValue("oldInvoiceId", invoice.id, fieldOptions)
    form.setValue("oldInvoiceNumber", invoice.invoiceNumber, fieldOptions)
    if (!line) {
      toast.success(`Found ${invoice.invoiceNumber} (${invoice.customer.name}): type the faulty unit below`)
      return
    }
    form.setValue("productId", line.productId, fieldOptions)
    form.setValue("sku", line.product.sku)
    form.setValue("title", line.product.title)
    form.setValue("warrantyEndsAt", line.warrantyEndsAt)
    form.setValue("model", "", fieldOptions)
    form.setValue("serialNumber", unit?.serialNumber ?? "", fieldOptions)
    toast.success(`Found on ${invoice.invoiceNumber}: ${invoice.customer.name}`)
  }

  const chooseProduct = (product: ProductRow) => {
    form.setValue("productId", product.id, fieldOptions)
    form.setValue("sku", product.sku)
    form.setValue("title", product.title)
    form.setValue("warrantyEndsAt", null)
    form.setValue("model", "", fieldOptions)
    setChoosingProduct(false)
  }

  const submit = (values: TroubleshootValues) => {
    // An edit keeps the saved moment unless it was changed: the input shows minutes only.
    const reportedAt = troubleshoot && !form.getFieldState("reportedAt").isDirty ? troubleshoot.reportedAt : new Date(values.reportedAt).toISOString()
    onSubmit(bodyOf(values, reportedAt))
  }

  // The required details, in the order the form asks for them; the first one missing is highlighted.
  const [customerId, customerName, customerPhone, model, serialNumber, installationDate, installerName, distributorName, country, city] = useWatch({
    control: form.control,
    name: ["customerId", "customerName", "customerPhone", "model", "serialNumber", "installationDate", "installerName", "distributorName", "country", "city"],
  })

  const steps = [
    { label: "Customer", done: isNonGp ? customerName.trim() !== "" && customerPhone.trim() !== "" : customerId !== "" },
    { label: "Faulty unit", done: (productId !== null || model.trim() !== "") && (isNonGp || serialNumber.trim() !== "") },
    {
      label: "Installation",
      done: [installationDate, installerName, distributorName, country, city].every((value) => value.trim() !== ""),
    },
  ]

  const next = steps.find((step) => !step.done)?.label

  const saveDisabled = pending || (troubleshoot !== undefined && !form.formState.isDirty)

  // A GP sale is picked; a unit bought elsewhere has its customer typed, and wasn't sold on a Gunda Power invoice.
  const setNonGp = (value: boolean) => {
    form.setValue("isNonGp", value, fieldOptions)
    if (value) clearInvoice()
  }

  return (
    <Form {...form}>
      <TopBarActions>
        <BackButton to={back.to} label={back.label} />
        {/* The top bar is outside the <form>; the `form` attribute ties the button to it. */}
        <TopBarButton tone="main" type="submit" form="troubleshoot-form" icon={SaveIcon} label={pending ? "Saving…" : submitLabel} disabled={saveDisabled} />
      </TopBarActions>
      <form id="troubleshoot-form" onSubmit={form.handleSubmit(submit)} className="mx-auto max-w-6xl space-y-5">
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
        {/* The quickest start for a GP unit: its sale fills the customer, the invoice, the product and the serial. */}
        {!isNonGp && (
          <div className="space-y-2 rounded-xl border-[1.5px] border-dashed border-primary/50 bg-primary/5 p-4">
            <p className="flex items-center gap-2 font-semibold">
              <SearchIcon className="size-4 text-primary" />
              Find the purchase
            </p>
            <p className="text-xs text-muted-foreground">
              Scan or type the faulty unit&apos;s serial, or a number from the customer&apos;s invoice. Advanced search finds it from the customer, product, date or amount.
            </p>
            <InvoiceLookup onPick={pickFromInvoice} />
          </div>
        )}
        {/* Not on the manufacturer's form: who the claim is for (the replacement email goes to them) and whose site it is. */}
        <Card className="gap-0 p-5 shadow-card">
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">
                  Customer
                  <RequiredMark />
                </p>
                <div className="flex rounded-md border p-0.5 text-xs" role="group" aria-label="Where it was bought">
                  {[
                    { label: `${company.name} sale`, value: false },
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
                  <TextField form={form} name="customerEmail" label="Email (the replacement email goes here)" inputMode="email" placeholder="e.g. nimal@example.com" className="sm:col-span-2" />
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
                            if (id !== form.getValues("savedCustomer")?.id) clearInvoice()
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
            <div className="space-y-3">
              <p className="font-semibold">End user</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField form={form} name="endUserName" label="Name" placeholder="e.g. Sunil Fernando" />
                <TextField form={form} name="endUserPhone" label="Phone" inputMode="tel" placeholder="e.g. 0712345678" />
                <TextField form={form} name="endUserEmail" label="Email" inputMode="email" placeholder="e.g. sunil@example.com" className="sm:col-span-2" />
              </div>
            </div>
          </div>
        </Card>
        {/* Laid out like the TS form sent to the manufacturer: its numbered boxes, the failure table, the remarks and the
            technician. Only the form scrolls sideways on a narrow screen. */}
        <div className="relative pt-3">
          <div aria-hidden className={cn(backCardClass, "bg-primary")}>
            <div className={backCardFadeClass} />
          </div>
          <Card className={glassCardClass}>
            <div className={glassEdgeClass} />
            <div className="overflow-x-auto p-5 text-xs sm:p-8">
              <div className="min-w-[56rem] border border-foreground/60">
                <div className="flex items-center justify-between border-b border-foreground/60 px-3 py-3">
                  <h2 className="text-sm font-semibold tracking-wide">
                    TROUBLESHOOTING PROCEDURES{" "}
                    <span className="font-normal text-muted-foreground">/ {troubleshoot?.troubleshootNumber ?? "number given when saved"}</span>
                  </h2>
                  <img src="/document-logo.png" alt={company.name} className="w-32" />
                </div>
                <div className="grid grid-cols-4 [&>div]:border-b [&>div]:border-foreground/30 [&>div:not(:nth-child(4n))]:border-r">
                  <Box label="1.0 Report Date" required>
                    <FormField
                      control={form.control}
                      name="reportedAt"
                      render={({ field }) => (
                        <FormItem>
                          <FormControl>
                            <Input type="datetime-local" aria-label="Report date" className={fillable} {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </Box>
                  <Box label="1.1 Installation Date" required>
                    <FormField
                      control={form.control}
                      name="installationDate"
                      render={({ field }) => (
                        <FormItem>
                          <FormControl>
                            <Input type="date" max={localDay(new Date())} aria-label="Installation date" className={fillable} {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </Box>
                  <Box label="1.2 Installer Company Name" required>
                    <TextField form={form} name="installerName" label="Installer company" hideLabel placeholder="e.g. Sunrise Solar (Pvt) Ltd" />
                  </Box>
                  <Box label="1.3 Distributor Company Name" required>
                    <TextField form={form} name="distributorName" label="Distributor company" hideLabel />
                  </Box>
                  <Box label="2.0 Model Type" required>
                    {productId ? (
                      <div className="flex items-start gap-1">
                        <div className="min-w-0">
                          <p className="font-medium">{productTitle}</p>
                          <p className="font-mono text-muted-foreground">{sku}</p>
                          {warrantyEndsAt && <p className="text-muted-foreground">Warranty until {format.date(warrantyEndsAt)}</p>}
                        </div>
                        <Button type="button" variant="ghost" size="icon" className="size-7 shrink-0" aria-label="Type the model instead" onClick={clearProduct}>
                          <XIcon />
                        </Button>
                      </div>
                    ) : (
                      <FormField
                        control={form.control}
                        name="model"
                        render={({ field }) => (
                          <FormItem>
                            <FormControl>
                              <Input aria-label="Model" placeholder="e.g. Solis S6-GR1P5K" className={fillable} {...field} />
                            </FormControl>
                            <Button type="button" variant="soft" size="sm" onClick={() => setChoosingProduct(true)}>
                              Pick a GP product
                            </Button>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    )}
                  </Box>
                  <Box label="2.1 Serial Number" required={!isNonGp}>
                    <TextField form={form} name="serialNumber" label="Serial number" hideLabel mono placeholder="e.g. 1031190233310024" />
                  </Box>
                  <Box label="2.2 Invoice Number">
                    {oldInvoiceNumber ? (
                      <div className="flex items-center justify-center gap-1">
                        <span className="font-mono">{oldInvoiceNumber}</span>
                        <Button type="button" variant="ghost" size="icon" className="size-7" aria-label="Remove the invoice" onClick={clearInvoice}>
                          <XIcon />
                        </Button>
                      </div>
                    ) : (
                      <p className="py-2 text-center text-muted-foreground">{isNonGp ? "Non-GP" : "Set by finding the purchase"}</p>
                    )}
                  </Box>
                  <Box label="2.3 Error shown on the display">
                    <TextField form={form} name="errorDisplay" label="Error shown on the display" hideLabel placeholder="e.g. Grid fault, flashing red" />
                  </Box>
                  <Box label="3.0 Country" required>
                    <TextField form={form} name="country" label="Country" hideLabel />
                  </Box>
                  <Box label="3.1 City" required>
                    <TextField form={form} name="city" label="City" hideLabel placeholder="e.g. Kandy" />
                  </Box>
                  <Box label="3.2 Software version">
                    <TextField form={form} name="softwareVersion" label="Software version" hideLabel placeholder="e.g. 3F0021" />
                  </Box>
                  <Box label="3.3 Grid standard selected now">
                    <TextField form={form} name="gridStandard" label="Grid standard selected now" hideLabel placeholder="e.g. USER-DEF" />
                  </Box>
                </div>
                <p className="border-b border-foreground/30 px-3 py-2 font-semibold">Failure Description</p>
                <table className="w-full [&_td]:border-foreground/30 [&_td]:px-3 [&_td]:py-2 [&_td]:align-top [&_tr]:border-b [&_tr]:border-foreground/30">
                  <colgroup>
                    <col className="w-[15%]" />
                    <col className="w-[35%]" />
                    <col className="w-[15%]" />
                    <col className="w-[35%]" />
                  </colgroup>
                  <tbody>
                    <tr>
                      <td className="border-r pt-4 font-medium">Error Code</td>
                      <td className="border-r">
                        <ErrorCodeField form={form} />
                      </td>
                      <td className="border-r pt-4 font-medium">Error Message</td>
                      <td>
                        <TextField form={form} name="errorMessage" label="Error message" hideLabel placeholder="e.g. GRID INTF" />
                      </td>
                    </tr>
                    <tr>
                      <td className="border-r font-medium">LED Light Status</td>
                      <td className="border-r">
                        <div className="flex flex-wrap gap-4">
                          <CheckField form={form} name="ledPower" label="Power" />
                          <CheckField form={form} name="ledOperation" label="Operation" />
                          <CheckField form={form} name="ledAlarm" label="Alarm" />
                        </div>
                      </td>
                      <td className="border-r pt-4 font-medium">Display Status</td>
                      <td>
                        <ChoiceField form={form} name="display" label="Display status" options={{ unknown: "Not checked", on: "On", off: "Off" }} />
                      </td>
                    </tr>
                    <tr>
                      <td className="border-r pt-4 font-medium">Ac Voltage</td>
                      <td className="border-r">
                        <Readings form={form} fields={[["acVoltageL1", "L1"], ["acVoltageL2", "L2"], ["acVoltageL3", "L3"], ["acVoltageNPe", "NPE"]]} />
                      </td>
                      <td className="border-r pt-4 font-medium">Grid Connection Type</td>
                      <td className="space-y-2">
                        <ChoiceField form={form} name="gridPhase" label="Grid connection" options={{ "": "Phase not checked", ...gridPhaseLabels }} />
                        <ChoiceField form={form} name="gridSystem" label="Grid system" options={{ "": "System not checked", ...gridSystemLabels }} />
                      </td>
                    </tr>
                    <tr>
                      <td className="border-r pt-4 font-medium">Pv Voltage</td>
                      <td className="border-r">
                        <Readings form={form} fields={[["pvVoltageDc1", "DC1"], ["pvVoltageDc2", "DC2"], ["pvVoltageDc3", "DC3"], ["pvVoltageDc4", "DC4"]]} />
                      </td>
                      {/* Not on the paper form: asked here, shown on the claim. */}
                      <td className="border-r pt-4 font-medium">DC insulation (ISO) check</td>
                      <td>
                        <ChoiceField form={form} name="dcInsulation" label="DC insulation (ISO) check" options={{ unknown: "Not checked", yes: "Passed", no: "Failed" }} />
                      </td>
                    </tr>
                    <tr>
                      <td className="border-r pt-4 font-medium">Battery Voltage</td>
                      <td className="border-r">
                        <TextField form={form} name="batteryVoltage" label="Battery voltage" hideLabel placeholder="e.g. 51.2 V (battery or hybrid only)" />
                      </td>
                      <td className="border-r pt-4 font-medium">Faulty Cell Voltages</td>
                      <td className="space-y-2">
                        {cells.fields.map((cell, index) => (
                          <div key={cell.id} className="grid grid-cols-[1fr_1fr_auto] items-start gap-2">
                            <TextField form={form} name={`batteryCells.${index}.cell`} label={`Cell ${index + 1}`} hideLabel placeholder="Cell, e.g. 7" />
                            <TextField form={form} name={`batteryCells.${index}.voltage`} label={`Cell ${index + 1} voltage`} hideLabel placeholder="e.g. 2.9 V" />
                            <Button type="button" variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" aria-label={`Remove cell ${index + 1}`} onClick={() => cells.remove(index)}>
                              <XIcon />
                            </Button>
                          </div>
                        ))}
                        {cells.fields.length < MAX_BATTERY_CELLS && (
                          <Button type="button" variant="soft" size="sm" onClick={() => cells.append({ cell: "", voltage: "" })}>
                            <PlusIcon />
                            Add a faulty cell
                          </Button>
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
                <div className="space-y-2 border-b border-foreground/60 px-3 py-3">
                  <p className="font-semibold">Fault Descriptions / Remarks</p>
                  <p className="text-muted-foreground">Anything else the manufacturer should know, up to {MAX_COMMENTS}. Printed on the forms.</p>
                  {comments.fields.map((comment, index) => (
                    <div key={comment.id} className="flex items-start gap-2">
                      <span className="pt-2 font-medium">{index + 1}.</span>
                      <FormField
                        control={form.control}
                        name={`installerComments.${index}.text`}
                        render={({ field }) => (
                          <FormItem className="flex-1">
                            <FormControl>
                              <Textarea rows={2} aria-label={`Comment ${index + 1}`} placeholder="e.g. Customer reports the unit trips every afternoon" className={fillable} {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <Button type="button" variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" aria-label={`Remove comment ${index + 1}`} onClick={() => comments.remove(index)}>
                        <XIcon />
                      </Button>
                    </div>
                  ))}
                  {comments.fields.length < MAX_COMMENTS && (
                    <Button type="button" variant="soft" size="sm" onClick={() => comments.append({ text: "" })}>
                      <PlusIcon />
                      Add a comment
                    </Button>
                  )}
                </div>
                <div className="px-3 py-3">
                  <p className="mb-2 text-center font-semibold underline">Technical Details</p>
                  <div className="grid max-w-2xl grid-cols-[9rem_1fr] items-center gap-x-3 gap-y-2">
                    <span className="font-medium">Technician Name :</span>
                    <TextField form={form} name="technicianName" label="Technician name" hideLabel placeholder="e.g. Kamal Silva" />
                    <span className="font-medium">Contact Number :</span>
                    <TextField form={form} name="technicianPhone" label="Technician contact number" hideLabel inputMode="tel" placeholder="e.g. 0771234567" />
                    <span className="font-medium">Email :</span>
                    <TextField form={form} name="technicianEmail" label="Technician email" hideLabel inputMode="email" placeholder="e.g. kamal@example.com" />
                  </div>
                </div>
              </div>
            </div>
            <ProductPickerDialog open={choosingProduct} onOpenChange={setChoosingProduct} addedIds={[]} onAdd={chooseProduct} title="Choose the product" actionLabel="Choose" />
          </Card>
        </div>
        {/* Also in the top bar: here it's where someone filling the form from top to bottom ends up. */}
        <div className="flex justify-end">
          <Button type="submit" variant="positive" size="lg" disabled={saveDisabled}>
            <SaveIcon />
            {pending ? "Saving…" : submitLabel === "Create" ? "Create troubleshoot" : submitLabel}
          </Button>
        </div>
      </form>
    </Form>
  )
}

// One numbered box of the TS form: its label over the field.
function Box({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="border-b border-foreground/30 px-3 py-1.5 text-center font-semibold">
        {label}
        {required && <RequiredMark />}
      </p>
      <div className="p-2">{children}</div>
    </div>
  )
}

// A labelled text input with its message: most of the report's fields.
function TextField({ form, name, label, required, hideLabel, mono, className, ...inputProps }: TextFieldProps) {
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel className={hideLabel ? "sr-only" : undefined}>
            {label}
            {required && <RequiredMark />}
          </FormLabel>
          <FormControl>
            <Input className={cn(fillable, mono && "font-mono")} {...inputProps} {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

// One of a few answers. The select has no empty value, so "not checked" is its own option ("" for the grid fields).
function ChoiceField({ form, name, label, options }: { form: UseFormReturn<TroubleshootValues>; name: ChoicePath; label: string; options: Record<string, string> }) {
  // Radix's Select can't hold "" as a value, so it stands in for it.
  const NONE = "none"

  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <Select value={field.value || NONE} onValueChange={(value) => field.onChange(value === NONE ? "" : value)}>
            <FormControl>
              <SelectTrigger aria-label={label} className={cn(fillable, "w-full")}>
                <SelectValue />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {Object.entries(options).map(([value, text]) => (
                <SelectItem key={value || NONE} value={value || NONE}>
                  {text}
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

function CheckField({ form, name, label }: { form: UseFormReturn<TroubleshootValues>; name: "ledPower" | "ledOperation" | "ledAlarm"; label: string }) {
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className="flex items-center gap-2">
          <FormControl>
            <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
          </FormControl>
          <FormLabel>{label}</FormLabel>
        </FormItem>
      )}
    />
  )
}

// A group of voltage readings (AC per phase, PV per DC input), as the form's lines: the label and the value typed as read.
function Readings({ form, fields }: { form: UseFormReturn<TroubleshootValues>; fields: [TextPath, string][] }) {
  return (
    <div className="grid grid-cols-[3rem_1fr] items-center gap-x-2 gap-y-1.5">
      {fields.map(([name, label]) => (
        <Fragment key={name}>
          <span className="font-medium">{label}</span>
          <TextField form={form} name={name} label={label} hideLabel placeholder="e.g. 230 V" />
        </Fragment>
      ))}
    </div>
  )
}

// The error code: typed, or picked from the codes inverters show, which fills the message.
function ErrorCodeField({ form }: { form: UseFormReturn<TroubleshootValues> }) {
  return (
    <FormField
      control={form.control}
      name="errorCode"
      render={({ field }) => (
        <FormItem>
          <div className="flex gap-2">
            <FormControl>
              <Input aria-label="Error code" placeholder="e.g. 1030" className={fillable} {...field} />
            </FormControl>
            <Select
              value=""
              onValueChange={(code) => {
                field.onChange(code)
                form.setValue("errorMessage", knownErrorCodes[code] ?? "", { shouldDirty: true })
              }}
            >
              <SelectTrigger aria-label="Pick a known error code" className="w-28 shrink-0">
                <SelectValue placeholder="Known…" />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(knownErrorCodes).map(([code, message]) => (
                  <SelectItem key={code} value={code}>
                    {code} · {message}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

import { zodResolver } from "@hookform/resolvers/zod"
import {
  ActivityIcon,
  BatteryChargingIcon,
  CpuIcon,
  HardHatIcon,
  MapPinIcon,
  MessageSquareTextIcon,
  PlusIcon,
  SaveIcon,
  SearchIcon,
  Trash2Icon,
  UserIcon,
  XIcon,
} from "lucide-react"
import { useState, type ComponentProps } from "react"
import { useFieldArray, useForm, useWatch, type UseFormReturn } from "react-hook-form"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { z } from "zod"

import { useFormat } from "@/app/settings"
import { FormSection, RequiredMark } from "@/components/FormSection"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, TopBarButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { CustomerPicker } from "@/pages/Customers/CustomerPicker"
import { InvoiceLookup } from "@/pages/MoneyDocuments/Invoices/InvoiceFinder"
import type { InvoicePick } from "@/pages/MoneyDocuments/Invoices/types"
import { ProductPickerDialog } from "@/pages/Products/ProductPicker"
import type { ProductRow } from "@/pages/Products/types"

import { useCreateTroubleshoot } from "./api"
import { gridPhaseLabels, gridSystemLabels, knownErrorCodes, localDay, pad, type NewTroubleshoot, type Troubleshoot } from "./types"

// A clock a little ahead on this computer isn't a time in the future (the server allows the same).
const CLOCK_SLACK_MS = 5 * 60_000
// What the server keeps (troubleshoots.schema.ts).
const MAX_COMMENTS = 5
const MAX_BATTERY_CELLS = 32

const text = (max: number) => z.string().max(max, `Up to ${max.toLocaleString()} characters`)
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

export function CreateTroubleshootPage() {
  const navigate = useNavigate()
  const createTroubleshoot = useCreateTroubleshoot()
  return (
    <TroubleshootForm
      title="Create troubleshoot"
      submitLabel="Create"
      back={{ to: "/troubleshoots", label: "Troubleshoots" }}
      pending={createTroubleshoot.isPending}
      onSubmit={(troubleshoot) => createTroubleshoot.mutate(troubleshoot, { onSuccess: (created) => navigate(`/troubleshoots/${created.id}`) })}
    />
  )
}

interface TroubleshootFormProps {
  title: string
  submitLabel: string
  back: { to: string; label: string }
  pending: boolean
  // Edit passes the saved troubleshoot; create starts empty.
  troubleshoot?: Troubleshoot
  onSubmit: (troubleshoot: NewTroubleshoot) => void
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

  return (
    <Form {...form}>
      <TopBarActions>
        <BackButton to={back.to} label={back.label} />
        {/* The top bar is outside the <form>; the `form` attribute ties the button to it. */}
        <TopBarButton
          tone="main"
          type="submit"
          form="troubleshoot-form"
          icon={SaveIcon}
          label={pending ? "Saving…" : submitLabel}
          disabled={pending || (troubleshoot !== undefined && !form.formState.isDirty)}
        />
      </TopBarActions>

      <form id="troubleshoot-form" onSubmit={form.handleSubmit(submit)} className="mx-auto max-w-6xl space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <Card className="gap-0 divide-y py-0 shadow-card">
          <FormSection
            title="Find the purchase"
            description="Scan or type the faulty unit's serial, or a number from the customer's invoice. Advanced search finds it from the customer, product, date or amount."
            icon={SearchIcon}
            tone="blue"
          >
            <div className="sm:col-span-2 lg:col-span-3">
              <InvoiceLookup onPick={pickFromInvoice} />
            </div>
          </FormSection>

          <FormSection
            title="Customer"
            description="A Gunda Power sale is picked; a unit bought elsewhere (non-GP) has its customer typed. The replacement email goes to this customer."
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
                        // A non-GP unit wasn't sold on a Gunda Power invoice.
                        if (checked === true) clearInvoice()
                      }}
                    />
                  </FormControl>
                  <FormLabel>Bought elsewhere (non-GP)</FormLabel>
                </FormItem>
              )}
            />
            {isNonGp ? (
              <>
                <TextField form={form} name="customerName" label="Name" required placeholder="e.g. Nimal Perera" />
                <TextField form={form} name="customerPhone" label="Phone" required inputMode="tel" placeholder="e.g. 0771234567" />
                <TextField form={form} name="customerEmail" label="Email" inputMode="email" placeholder="e.g. nimal@example.com" />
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
                            if (id !== form.getValues("savedCustomer")?.id) clearInvoice()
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
                      <Button type="button" variant="ghost" size="icon" aria-label="Remove the invoice" onClick={clearInvoice}>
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

          <FormSection
            title="Faulty unit"
            description="A serial Gunda Power sold must be the purchase found above; it is linked to its unit when saved, which sets the product."
            icon={CpuIcon}
            tone="violet"
          >
            {productId ? (
              <FormItem>
                <FormLabel>Product</FormLabel>
                <div className="flex items-start gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{sku}</p>
                    <p className="text-sm">{productTitle}</p>
                    {warrantyEndsAt && <p className="text-xs text-muted-foreground">Warranty until {format.date(warrantyEndsAt)}</p>}
                  </div>
                  <Button type="button" variant="ghost" size="icon" aria-label="Type the model instead" onClick={clearProduct}>
                    <XIcon />
                  </Button>
                </div>
              </FormItem>
            ) : (
              <FormField
                control={form.control}
                name="model"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Model
                      <RequiredMark />
                    </FormLabel>
                    <div className="flex gap-2">
                      <FormControl>
                        <Input placeholder="e.g. Solis S6-GR1P5K" {...field} />
                      </FormControl>
                      <Button type="button" variant="soft" onClick={() => setChoosingProduct(true)}>
                        GP product
                      </Button>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <TextField form={form} name="serialNumber" label="Serial number" required={!isNonGp} mono placeholder="e.g. 1031190233310024" />
            <TextField form={form} name="softwareVersion" label="Software version" placeholder="e.g. 3F0021" />
            <ChoiceField
              form={form}
              name="dcInsulation"
              label="DC insulation (ISO) check passed"
              options={{ unknown: "Not checked", yes: "Yes", no: "No" }}
            />
            <ProductPickerDialog
              open={choosingProduct}
              onOpenChange={setChoosingProduct}
              addedIds={[]}
              onAdd={chooseProduct}
              title="Choose the product"
              actionLabel="Choose"
            />
          </FormSection>

          <FormSection title="Installation" description="When the fault was reported, and where and by whom the unit was installed." icon={MapPinIcon} tone="amber">
            <FormField
              control={form.control}
              name="reportedAt"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Reported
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
              name="installationDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Installation date
                    <RequiredMark />
                  </FormLabel>
                  <FormControl>
                    <Input type="date" max={localDay(new Date())} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <TextField form={form} name="installerName" label="Installer company" required placeholder="e.g. Sunrise Solar (Pvt) Ltd" />
            <TextField form={form} name="distributorName" label="Distributor company" required />
            <TextField form={form} name="country" label="Country" required />
            <TextField form={form} name="city" label="City" required placeholder="e.g. Kandy" />
            <TextField form={form} name="gridStandard" label="Grid standard selected now" placeholder="e.g. USER-DEF" />
          </FormSection>

          <FormSection title="Failure" description="What the unit shows, and the readings taken on site." icon={ActivityIcon} tone="rose">
            <ErrorCodeField form={form} />
            <TextField form={form} name="errorMessage" label="Error message" className="lg:col-span-2" placeholder="e.g. GRID INTF" />
            <TextField form={form} name="errorDisplay" label="Error shown on the display" className="sm:col-span-2 lg:col-span-3" placeholder="e.g. Grid fault, flashing red" />
            <div className="space-y-2">
              <p className="text-sm font-medium">LED lights on</p>
              <div className="flex flex-wrap gap-4">
                <CheckField form={form} name="ledPower" label="Power" />
                <CheckField form={form} name="ledOperation" label="Operation" />
                <CheckField form={form} name="ledAlarm" label="Alarm" />
              </div>
            </div>
            <ChoiceField form={form} name="display" label="Display" options={{ unknown: "Not checked", on: "On", off: "Off" }} />
            <div className="hidden lg:block" />
            <ChoiceField form={form} name="gridPhase" label="Grid connection" options={{ "": "Not checked", ...gridPhaseLabels }} />
            <ChoiceField form={form} name="gridSystem" label="Grid system" options={{ "": "Not checked", ...gridSystemLabels }} />
            <div className="hidden lg:block" />
            <Readings form={form} title="AC voltage" fields={[["acVoltageL1", "L1"], ["acVoltageL2", "L2"], ["acVoltageL3", "L3"], ["acVoltageNPe", "N-PE"]]} />
            <Readings form={form} title="PV voltage" fields={[["pvVoltageDc1", "DC1"], ["pvVoltageDc2", "DC2"], ["pvVoltageDc3", "DC3"], ["pvVoltageDc4", "DC4"]]} />
          </FormSection>

          <FormSection title="Battery" description="For a battery or hybrid system: its voltage and the faulty cells." icon={BatteryChargingIcon} tone="teal">
            <TextField form={form} name="batteryVoltage" label="Battery voltage" placeholder="e.g. 51.2 V" />
            <div className="space-y-2 sm:col-span-2 lg:col-span-3">
              {cells.fields.length > 0 && <p className="text-sm font-medium">Faulty cells</p>}
              {cells.fields.map((cell, index) => (
                <div key={cell.id} className="grid grid-cols-[1fr_1fr_auto] items-start gap-2 sm:max-w-md">
                  <TextField form={form} name={`batteryCells.${index}.cell`} label={`Cell ${index + 1}`} hideLabel placeholder="Cell, e.g. 7" />
                  <TextField form={form} name={`batteryCells.${index}.voltage`} label={`Cell ${index + 1} voltage`} hideLabel placeholder="Voltage, e.g. 2.9 V" />
                  <Button type="button" variant="ghost" size="icon" className="text-destructive" aria-label={`Remove cell ${index + 1}`} onClick={() => cells.remove(index)}>
                    <Trash2Icon />
                  </Button>
                </div>
              ))}
              {cells.fields.length < MAX_BATTERY_CELLS && (
                <Button type="button" variant="soft" size="sm" onClick={() => cells.append({ cell: "", voltage: "" })}>
                  <PlusIcon />
                  Add a faulty cell
                </Button>
              )}
            </div>
          </FormSection>

          <FormSection title="On-site check" description="The technician who checked the unit, and whose site it is installed at." icon={HardHatIcon} tone="blue">
            <TextField form={form} name="technicianName" label="Technician" placeholder="e.g. Kamal Silva" />
            <TextField form={form} name="technicianPhone" label="Technician phone" inputMode="tel" placeholder="e.g. 0771234567" />
            <TextField form={form} name="technicianEmail" label="Technician email" inputMode="email" placeholder="e.g. kamal@example.com" />
            <TextField form={form} name="endUserName" label="End user" placeholder="e.g. Sunil Fernando" />
            <TextField form={form} name="endUserPhone" label="End user phone" inputMode="tel" placeholder="e.g. 0712345678" />
            <TextField form={form} name="endUserEmail" label="End user email" inputMode="email" placeholder="e.g. sunil@example.com" />
          </FormSection>

          <FormSection title="Installer comments" description={`Anything else the manufacturer should know, up to ${MAX_COMMENTS}. Printed on the forms.`} icon={MessageSquareTextIcon} tone="violet">
            <div className="space-y-2 sm:col-span-2 lg:col-span-3">
              {comments.fields.map((comment, index) => (
                <div key={comment.id} className="flex items-start gap-2">
                  <FormField
                    control={form.control}
                    name={`installerComments.${index}.text`}
                    render={({ field }) => (
                      <FormItem className="flex-1">
                        <FormControl>
                          <Textarea rows={2} aria-label={`Comment ${index + 1}`} placeholder="e.g. Customer reports the unit trips every afternoon" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <Button type="button" variant="ghost" size="icon" className="text-destructive" aria-label={`Remove comment ${index + 1}`} onClick={() => comments.remove(index)}>
                    <Trash2Icon />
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
          </FormSection>
        </Card>
      </form>
    </Form>
  )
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
            <Input className={mono ? "font-mono" : undefined} {...inputProps} {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

type ChoicePath = "dcInsulation" | "display" | "gridPhase" | "gridSystem"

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
          <FormLabel>{label}</FormLabel>
          <Select value={field.value || NONE} onValueChange={(value) => field.onChange(value === NONE ? "" : value)}>
            <FormControl>
              <SelectTrigger className="w-full">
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

// A group of voltage readings (AC per phase, PV per DC input), typed as read, with their unit.
function Readings({ form, title, fields }: { form: UseFormReturn<TroubleshootValues>; title: string; fields: [TextPath, string][] }) {
  return (
    <fieldset className="space-y-2 sm:col-span-2 lg:col-span-3">
      <legend className="mb-2 text-sm font-medium">{title}</legend>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {fields.map(([name, label]) => (
          <TextField key={name} form={form} name={name} label={label} placeholder="e.g. 230 V" />
        ))}
      </div>
    </fieldset>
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
          <FormLabel>Error code</FormLabel>
          <div className="flex gap-2">
            <FormControl>
              <Input placeholder="e.g. 1030" {...field} />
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
    distributorName: "Gunda Power (Private) Limited",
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

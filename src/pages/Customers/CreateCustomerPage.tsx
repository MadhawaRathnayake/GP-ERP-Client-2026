import { zodResolver } from "@hookform/resolvers/zod"
import { PlusIcon, SaveIcon } from "lucide-react"
import { type ReactNode, useState } from "react"
import { useForm, useFormContext, useWatch } from "react-hook-form"
import { useNavigate } from "react-router-dom"
import { z } from "zod"

import { COUNTRIES } from "@/app/countries"
import { useSettings } from "@/app/settings"
import { RequiredMark } from "@/components/FormSection"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { fillable } from "@/pages/MoneyDocuments/lineForm"

import { useCreateCustomer } from "./api"
import type { Customer, NewCustomer } from "./types"

const optionalText = (max: number) => z.string().trim().max(max)

const optionalMatch = (pattern: RegExp, message: string) =>
  z
    .string()
    .trim()
    .refine((value) => value === "" || pattern.test(value), message)

const splitPhones = (value: string) =>
  value
    .split(",")
    .map((phone) => phone.trim())
    .filter(Boolean)

function toFormValues(customer: Customer | undefined, defaultCountry: string): CustomerValues {
  return {
    code: customer?.code ?? "",
    type: customer?.type ?? "B2B",
    title: customer?.title ?? "",
    name: customer?.name ?? "",
    phones: customer?.phones.join(", ") ?? "",
    email: customer?.email ?? "",
    houseNumber: customer?.houseNumber ?? "",
    street: customer?.street ?? "",
    city: customer?.city ?? "",
    district: customer?.district ?? "",
    province: customer?.province ?? "",
    country: customer?.country ?? defaultCountry,
    contactPerson: customer?.contactPerson ?? "",
    contactPhones: customer?.contactPhones.join(", ") ?? "",
    vatNumber: customer?.vatNumber ?? "",
    tinNumber: customer?.tinNumber ?? "",
    pvNumber: customer?.pvNumber ?? "",
    notes: customer?.notes ?? "",
    isCommissioned: customer?.isCommissioned ?? false,
  }
}

function toNewCustomer(values: CustomerValues): NewCustomer {
  return {
    code: values.code,
    type: values.type,
    title: values.type === "B2C" ? values.title || null : null,
    name: values.name,
    country: values.country,
    phones: splitPhones(values.phones),
    email: values.email || null,
    houseNumber: values.houseNumber || null,
    street: values.street || null,
    city: values.city || null,
    district: values.district || null,
    province: values.province || null,
    contactPerson: values.contactPerson || null,
    contactPhones: splitPhones(values.contactPhones),
    vatNumber: values.vatNumber || null,
    tinNumber: values.tinNumber || null,
    pvNumber: values.pvNumber || null,
    notes: values.notes || null,
    isCommissioned: values.isCommissioned,
  }
}

function partsWithValues(values: CustomerValues) {
  return optionalPartNames.filter((part) => optionalParts[part].fields.some((field) => values[field] !== ""))
}

const phoneList = z
  .string()
  .refine(
    (value) => splitPhones(value).every((phone) => /^\+?\d{7,15}$/.test(phone)),
    "Enter phone numbers like +94771234567, separated by commas",
  )
  .refine((value) => splitPhones(value).length <= 10, "Up to 10 phone numbers")

const schema = z.object({
  code: z.string().trim().min(1, "Code is required").max(64),
  type: z.enum(["B2B", "B2C"]),
  title: optionalText(20),
  name: z.string().trim().min(1, "Name is required").max(200),
  phones: phoneList,
  email: z.union([z.literal(""), z.email("Enter a valid email")]),
  houseNumber: optionalText(50),
  street: optionalText(200),
  city: optionalText(100),
  district: optionalText(100),
  province: optionalText(100),
  country: z.string().length(3, "Choose a country"),
  contactPerson: optionalText(200),
  contactPhones: phoneList,
  vatNumber: optionalMatch(/^\d{9}-\d{4}$/, "Enter a VAT number like 109860522-7000"),
  tinNumber: optionalMatch(/^\d{9}$/, "Enter a TIN number like 109860522"),
  pvNumber: optionalMatch(/^PV-\d+$/, "Enter a PV number like PV-00300617"),
  notes: optionalText(2000),
  isCommissioned: z.boolean(),
})

const optionalParts = {
  contactPerson: { label: "Contact person", fields: ["contactPerson", "contactPhones"] },
  tax: { label: "Tax numbers", fields: ["vatNumber", "tinNumber", "pvNumber"] },
  notes: { label: "Notes", fields: ["notes"] },
} satisfies Record<string, { label: string; fields: TextFieldName[] }>

const optionalPartNames = Object.keys(optionalParts) as OptionalPart[]

const blueBackCardClass =
  "absolute inset-x-0 top-0 h-14 rounded-2xl bg-linear-to-r from-primary/90 via-primary/60 to-primary/30 shadow-md shadow-primary/20"

const glassCardClass =
  "relative gap-0 overflow-hidden border-white/60 bg-card/75 py-0 shadow-2xl shadow-primary/15 inset-shadow-sm inset-shadow-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-card/70 dark:shadow-black/40 dark:inset-shadow-white/10"

type CustomerValues = z.infer<typeof schema>
type TextFieldName = Exclude<keyof CustomerValues, "type" | "country" | "isCommissioned">
type OptionalPart = keyof typeof optionalParts

interface CustomerFormProps {
  title: string
  submitLabel: string
  back: { to: string; label: string }
  pending: boolean
  customer?: Customer
  onSubmit: (customer: NewCustomer) => void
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
  keyboard?: "tel" | "email"
}

export function CreateCustomerPage() {
  const navigate = useNavigate()
  const createCustomer = useCreateCustomer()

  const createAndOpenCustomer = (customer: NewCustomer) =>
    createCustomer.mutate(customer, {
      onSuccess: (created) => navigate(`/customers/${created.id}`, { replace: true }),
    })

  return (
    <CustomerForm
      title="New customer"
      submitLabel="Create customer"
      back={{ to: "/customers", label: "Customers" }}
      pending={createCustomer.isPending}
      onSubmit={createAndOpenCustomer}
    />
  )
}

export function CustomerForm({ title, submitLabel, back, pending, customer, onSubmit }: CustomerFormProps) {
  const isEditing = customer !== undefined

  const { data: settings } = useSettings()

  const form = useForm<CustomerValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(customer, settings?.country ?? ""),
  })
  const [shownParts, setShownParts] = useState(() => new Set(partsWithValues(form.getValues())))

  const hiddenParts = optionalPartNames.filter((part) => !shownParts.has(part))
  const saveLabel = pending ? "Saving…" : submitLabel
  const cannotSave = pending || (isEditing && !form.formState.isDirty)

  const showPart = (part: OptionalPart) => setShownParts((parts) => new Set(parts).add(part))

  const removePart = (part: OptionalPart) => {
    setShownParts((parts) => new Set([...parts].filter((shown) => shown !== part)))
    optionalParts[part].fields.forEach((field) => form.setValue(field, "", { shouldDirty: true }))
  }

  const saveCustomer = (values: CustomerValues) => onSubmit(toNewCustomer(values))

  return (
    <Form {...form}>
      <TopBarActions>
        <BackButton to={back.to} label={back.label} />
      </TopBarActions>

      <form id="customer-form" onSubmit={form.handleSubmit(saveCustomer)} className="mx-auto max-w-4xl space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <CommissionField />
        </div>

        <div className="relative pt-3">
          <div aria-hidden className={blueBackCardClass} />

          <Card className={glassCardClass}>
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/60 to-transparent" />
            <div className="relative flex flex-col gap-7 p-5 text-sm sm:p-8">
              <div className="grid gap-x-10 gap-y-7 md:grid-cols-2">
                <Part title="Customer">
                  <CustomerTypeField />
                  <PersonTitleField />
                  <TextField name="name" label="Name" placeholder="Acme Solar (Pvt) Ltd" required />
                  <TextField name="code" label="Code" placeholder="CUS-ACME" required />
                </Part>
                <Part title="Contact">
                  <TextField
                    name="phones"
                    label="Phones"
                    placeholder="+94771234567, +94112345678"
                    keyboard="tel"
                    required
                  />
                  <TextField name="email" label="Email" placeholder="name@company.lk" keyboard="email" />
                </Part>
              </div>

              <Part title="Address" divided>
                <div className="grid gap-3 sm:grid-cols-3">
                  <TextField name="houseNumber" label="House no." placeholder="42/1" />
                  <TextField name="street" label="Street" placeholder="Galle Road" />
                  <TextField name="city" label="City" placeholder="Colombo 03" />
                  <TextField name="district" label="District" placeholder="Colombo" />
                  <TextField name="province" label="Province" placeholder="Western" />
                  <CountryField />
                </div>
              </Part>

              {shownParts.has("contactPerson") && (
                <Part title="Contact person" divided onRemove={() => removePart("contactPerson")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <TextField name="contactPerson" label="Name" placeholder="Nimal Perera" />
                    <TextField name="contactPhones" label="Phones" placeholder="+94771234567" keyboard="tel" />
                  </div>
                </Part>
              )}

              {shownParts.has("tax") && (
                <Part title="Tax numbers" divided onRemove={() => removePart("tax")}>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <TextField name="vatNumber" label="VAT" placeholder="109860522-7000" />
                    <TextField name="tinNumber" label="TIN" placeholder="109860522" />
                    <TextField name="pvNumber" label="PV" placeholder="PV-00300617" />
                  </div>
                </Part>
              )}

              {shownParts.has("notes") && (
                <Part title="Notes" divided onRemove={() => removePart("notes")}>
                  <NotesField />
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

interface PartProps {
  title: string
  divided?: boolean
  onRemove?: () => void
  children: ReactNode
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

function TextField({ name, label, placeholder, required, keyboard }: TextFieldProps) {
  const { control } = useFormContext<CustomerValues>()

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FieldLabel label={label} required={required} />
          <FormControl>
            <Input
              className={fillable}
              placeholder={placeholder}
              inputMode={keyboard}
              type={keyboard === "email" ? "email" : "text"}
              {...field}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

function PersonTitleField() {
  const isPerson = useWatch<CustomerValues, "type">({ name: "type" }) === "B2C"
  if (!isPerson) return null
  return <TextField name="title" label="Title" placeholder="Mr, Mrs, Dr" />
}

function CustomerTypeField() {
  const { control, setValue } = useFormContext<CustomerValues>()

  const changeType = (type: CustomerValues["type"], onChange: (type: CustomerValues["type"]) => void) => {
    onChange(type)
    if (type === "B2B") setValue("title", "", { shouldDirty: true })
  }

  return (
    <FormField
      control={control}
      name="type"
      render={({ field }) => (
        <FormItem>
          <FieldLabel label="Type" required />
          <Select
            value={field.value}
            onValueChange={(type: CustomerValues["type"]) => changeType(type, field.onChange)}
          >
            <FormControl>
              <SelectTrigger className={cn(fillable, "w-full")}>
                <SelectValue />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              <SelectItem value="B2B">Business</SelectItem>
              <SelectItem value="B2C">Person</SelectItem>
            </SelectContent>
          </Select>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

function CountryField() {
  const { control } = useFormContext<CustomerValues>()

  return (
    <FormField
      control={control}
      name="country"
      render={({ field }) => (
        <FormItem>
          <FieldLabel label="Country" required />
          <Select value={field.value} onValueChange={field.onChange}>
            <FormControl>
              <SelectTrigger className={cn(fillable, "w-full")}>
                <SelectValue placeholder="Choose a country" />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {Object.entries(COUNTRIES).map(([code, name]) => (
                <SelectItem key={code} value={code}>
                  {name}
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

function NotesField() {
  const { control } = useFormContext<CustomerValues>()

  return (
    <FormField
      control={control}
      name="notes"
      render={({ field }) => (
        <FormItem>
          <FormControl>
            <Textarea
              className={fillable}
              rows={3}
              placeholder="Only the team sees these"
              aria-label="Notes"
              {...field}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

function CommissionField() {
  const { control } = useFormContext<CustomerValues>()

  return (
    <FormField
      control={control}
      name="isCommissioned"
      render={({ field }) => (
        <FormItem>
          <div className="flex items-center gap-2.5 rounded-xl border bg-card px-3 py-2.5 shadow-xs">
            <FormControl>
              <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
            </FormControl>
            <FormLabel className="font-medium">Commissioned</FormLabel>
          </div>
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

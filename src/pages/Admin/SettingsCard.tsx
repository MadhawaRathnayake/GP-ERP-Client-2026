import { zodResolver } from "@hookform/resolvers/zod"
import type { ReactNode } from "react"
import { useForm, useWatch } from "react-hook-form"
import { z } from "zod"
import { useCan } from "@/app/auth"
import { COUNTRIES } from "@/app/countries"
import { useSettings, useUpdateSettings, type Settings } from "@/app/settings"
import { Button } from "@/components/ui/button"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { isEmail, splitEmails } from "@/pages/Troubleshoots/types"

const isTimeZone = (timezone: string) => {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: timezone })
    return true
  } catch {
    return false
  }
}

const toValues = (settings: Settings): SettingsValues => ({
  currency: settings.currency,
  country: settings.country,
  timezone: settings.timezone,
  vatRate: String(settings.vatRate),
  vatMethod: settings.vatMethod,
  afterSalesEmailCc: settings.afterSalesEmailCc.join("\n"),
})

// How an amount will look with the typed currency; nothing while the code isn't a real one yet.
const moneyExample = (currency: string) => {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: currency.trim() }).format(12500)
  } catch {
    return null
  }
}

// The time now in the typed time zone; nothing while the name isn't a real one yet.
const timeExample = (timezone: string) =>
  isTimeZone(timezone.trim())
    ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: timezone.trim() }).format(
        new Date(),
      )
    : null

// What the server keeps (afterSalesEmailCc in settings.schema.ts).
const MAX_AFTER_SALES_CC = 30

const schema = z.object({
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Use a 3-letter currency code, e.g. LKR"),
  country: z.string().length(3, "Choose a country"),
  timezone: z.string().trim().refine(isTimeZone, "Use a time zone name, e.g. Asia/Colombo"),
  // Typed as text and converted on submit, like the other number fields.
  vatRate: z
    .string()
    .trim()
    .regex(/^\d{1,3}(\.\d{1,2})?$/, "Enter a percent, e.g. 18 or 7.5")
    .refine((value) => Number(value) <= 100, "Up to 100%"),
  vatMethod: z.enum(["flat", "perProduct"]),
  // Typed as a list; each address is checked so the wrong one can be named.
  afterSalesEmailCc: z.string().superRefine((text, ctx) => {
    const addresses = splitEmails(text)
    const wrong = addresses.filter((address) => !isEmail(address))
    if (wrong.length > 0) ctx.addIssue({ code: "custom", message: `Not an email address: ${wrong.join(", ")}` })
    else if (addresses.length > MAX_AFTER_SALES_CC) ctx.addIssue({ code: "custom", message: `Up to ${MAX_AFTER_SALES_CC} addresses` })
  }),
})

type SettingsValues = z.infer<typeof schema>

export function SettingsCard() {
  const settings = useSettings()

  if (settings.isPending) return <p className="text-sm text-muted-foreground">Loading settings…</p>

  if (settings.isError) return <p className="text-sm text-destructive">Could not load settings: {settings.error.message}</p>

  return <SettingsForm settings={settings.data} />
}

// Mounts once settings have loaded, so the form starts with the saved values.
function SettingsForm({ settings }: { settings: Settings }) {
  const can = useCan()
  const canEdit = can("SETTINGS.EDIT")
  const updateSettings = useUpdateSettings()
  const form = useForm<SettingsValues>({
    resolver: zodResolver(schema),
    defaultValues: toValues(settings),
  })
  const [currency, timezone, emails] = useWatch({ control: form.control, name: ["currency", "timezone", "afterSalesEmailCc"] })

  const money = moneyExample(currency)

  const now = timeExample(timezone)

  const emailCount = splitEmails(emails).length

  const onSubmit = (values: SettingsValues) => {
    updateSettings.mutate(
      { ...values, vatRate: Number(values.vatRate), afterSalesEmailCc: splitEmails(values.afterSalesEmailCc) },
      { onSuccess: (saved) => form.reset(toValues(saved)) },
    )
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="max-w-3xl space-y-6">
        {!canEdit && (
          <p className="text-sm text-muted-foreground">
            You can look but not change these: that needs Settings → Edit, which only the Super Admin gives.
          </p>
        )}
        <fieldset disabled={!canEdit} className="space-y-6">
          <SettingsGroup title="Money and time">
            <FormField
              control={form.control}
              name="currency"
              render={({ field }) => (
                <SettingRow label="Currency" hint={money ? `Amounts show like ${money}` : "A 3-letter code, e.g. LKR"}>
                  <FormControl>
                    <Input className="uppercase" placeholder="LKR" {...field} />
                  </FormControl>
                </SettingRow>
              )}
            />
            <FormField
              control={form.control}
              name="country"
              render={({ field }) => (
                <SettingRow label="Country" hint="The company’s own country. Customers and suppliers there count as local; their addresses leave it out.">
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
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
                </SettingRow>
              )}
            />
            <FormField
              control={form.control}
              name="timezone"
              render={({ field }) => (
                <SettingRow label="Time zone" hint={now ? `Dates follow it. Now there: ${now}` : "e.g. Asia/Colombo"}>
                  <FormControl>
                    <Input placeholder="Asia/Colombo" {...field} />
                  </FormControl>
                </SettingRow>
              )}
            />
            <FormField
              control={form.control}
              name="vatRate"
              render={({ field }) => (
                <SettingRow label="VAT rate" hint="Used on new quotation and invoice lines.">
                  <div className="relative">
                    <FormControl>
                      <Input inputMode="decimal" placeholder="18" className="pr-8" {...field} />
                    </FormControl>
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">
                      %
                    </span>
                  </div>
                </SettingRow>
              )}
            />
            <FormField
              control={form.control}
              name="vatMethod"
              render={({ field }) => (
                <SettingRow
                  label="VAT on each product"
                  hint="Which VAT rate a product on a new quotation or invoice gets. Saved ones keep theirs. A product's own rate is set on the product."
                >
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="flat">The VAT rate above, for every product</SelectItem>
                      {/* The server refuses it until repair and warranty invoices use a product's own rate too. */}
                      <SelectItem value="perProduct" disabled>
                        The product&apos;s own rate, else the one above (not yet: repair and warranty invoices don&apos;t use it)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </SettingRow>
              )}
            />
          </SettingsGroup>
          <SettingsGroup title="After-sales email">
            <FormField
              control={form.control}
              name="afterSalesEmailCc"
              render={({ field }) => (
                <SettingRow
                  label="Copy to"
                  hint={`Every warranty replacement email is copied to these addresses. One per line, ${emailCount} of ${MAX_AFTER_SALES_CC}.`}
                  wide
                >
                  <FormControl>
                    <Textarea rows={3} inputMode="email" placeholder="aftersales@gundapower.com" {...field} />
                  </FormControl>
                </SettingRow>
              )}
            />
          </SettingsGroup>
        </fieldset>
        {canEdit && form.formState.isDirty && (
          <div className="sticky bottom-4 flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 shadow-card">
            <p className="text-sm">You have changes that aren&apos;t saved yet.</p>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => form.reset()} disabled={updateSettings.isPending}>
                Discard
              </Button>
              <Button type="submit" variant="strong" disabled={updateSettings.isPending}>
                {updateSettings.isPending ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </div>
        )}
      </form>
    </Form>
  )
}

function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
      <div className="divide-y rounded-xl border bg-card">{children}</div>
    </section>
  )
}

// One setting: what it is and what it does on the left, the field on the right (under it when `wide`).
function SettingRow({ label, hint, wide, children }: { label: string; hint: string; wide?: boolean; children: ReactNode }) {
  return (
    <FormItem className={wide ? "gap-3 px-5 py-4" : "grid gap-3 px-5 py-4 sm:grid-cols-[1fr_16rem] sm:items-center"}>
      <div className="space-y-0.5">
        <FormLabel>{label}</FormLabel>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      <div className="space-y-1.5">
        {children}
        <FormMessage />
      </div>
    </FormItem>
  )
}

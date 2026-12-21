import { zodResolver } from "@hookform/resolvers/zod"
import { BanknoteIcon, ClipboardListIcon, PackageIcon, SaveIcon, UserIcon } from "lucide-react"
import { useMemo, useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { z } from "zod"
import { useCan } from "@/app/auth"
import { useFormat, useSettings } from "@/app/settings"
import { FormSection, RequiredMark } from "@/components/FormSection"
import { PageLoader } from "@/components/PageLoader"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, TopBarButton } from "@/components/TopBarButton"
import { Card } from "@/components/ui/card"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { newRequestKey } from "@/lib/http"
import { CustomerPicker } from "@/pages/Customers/CustomerPicker"
import { invoiceNumberOf, isCancelled, paymentDetailsLabels, paymentMethodLabels, type PaymentMethod } from "@/pages/MoneyDocuments/Invoices/types"
import { useProducts } from "@/pages/Products/api"
import { lineAmounts } from "@/pages/MoneyDocuments/lineForm"
import { useRepair } from "@/pages/Repairs/api"
import { canInvoice } from "@/pages/Repairs/types"
import { useCreateRepairInvoice } from "./api"
import type { RepairInvoiceFields } from "./types"

// Money as the server stores it: 2 decimals at most. Prices and the service charge are without VAT.
const amount = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/, "Enter an amount, e.g. 1250.50")

const schema = z
  .object({
    customerId: z.string().min(1, "Choose the customer who pays"),
    paymentMethod: z.enum(["", "cash", "credit", "cheque", "bankTransfer"]),
    paymentDetails: z.string().trim().max(200, "Up to 200 characters"),
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the due date"),
    notes: z.string().trim().max(2000, "Up to 2,000 characters"),
    serviceCharge: amount,
    // The repair's spare parts, one line each; only the price can change.
    lines: z.array(z.object({ productId: z.string(), sku: z.string(), title: z.string(), quantity: z.number(), unitPrice: amount })),
  })
  .refine((values) => values.paymentMethod !== "", { path: ["paymentMethod"], message: "Choose how it was paid" })

export type RepairInvoiceValues = z.infer<typeof schema>

// What the form shows of the repair job it bills.
export interface JobInfo {
  repairNumber: string
  repairReceivedNoteNumber: string
  isNonGp: boolean
  // A non-GP note's typed customer, to find or create the matching customer.
  typedCustomer: { name: string | null; phone: string | null } | null
  items: { model: string; serialNumber: string | null }[]
}

interface RepairInvoiceFormProps {
  title: string
  submitLabel: string
  back: { to: string; label: string }
  pending: boolean
  job: JobInfo
  initial: RepairInvoiceValues
  // Edit saves only when something changed.
  isEdit?: boolean
  onSubmit: (fields: RepairInvoiceFields) => void
}

// Opened from a completed repair (?repairId=), by its Create invoice button. The repair page is where the button is,
// so the user can also view repairs.
export function CreateRepairInvoicePage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const repairId = searchParams.get("repairId") ?? ""

  const repair = useRepair(repairId)

  const products = useProducts()

  const { data: settings } = useSettings()

  const [requestKey] = useState(newRequestKey)

  const createInvoice = useCreateRepairInvoice(requestKey)

  const back = repairId ? { to: `/repairs/${repairId}`, label: repair.data?.repairNumber ?? "Repair" } : { to: "/repair-invoices", label: "Repair invoices" }

  // Say why before showing a form the server would refuse.
  const live = repair.data?.invoices.find((invoice) => !isCancelled(invoice.status))

  const blocked = (() => {
    if (!repairId) return <p className="text-sm text-muted-foreground">A repair invoice is made from its repair: open the completed repair and use Create invoice.</p>
    if (repair.isPending) return <PageLoader />
    if (repair.isError) return <QueryError error={repair.error} />
    if (live) {
      return (
        <p className="text-sm text-muted-foreground">
          {repair.data.repairNumber} already has invoice{" "}
          <Link to={`/repair-invoices/${live.id}`} className="font-mono text-primary hover:underline">
            {invoiceNumberOf(live)}
          </Link>
          . A repair has one invoice: cancel it to make another.
        </p>
      )
    }
    if (!canInvoice(repair.data.status)) return <p className="text-sm text-muted-foreground">A repair is invoiced once it is completed.</p>
    return null
  })()

  if (blocked || !repair.data) {
    return (
      <div className="space-y-4">
        <TopBarActions>
          <BackButton to={back.to} label={back.label} />
        </TopBarActions>
        {blocked}
      </div>
    )
  }

  const saved = repair.data

  const note = saved.repairReceivedNote

  const priceOf = (productId: string) => products.data?.find((product) => product.id === productId)?.price ?? 0

  return (
    <RepairInvoiceForm
      title={`Create invoice for repair ${saved.repairNumber}`}
      submitLabel="Create"
      back={back}
      pending={createInvoice.isPending}
      job={{
        repairNumber: saved.repairNumber,
        repairReceivedNoteNumber: note.repairReceivedNoteNumber,
        isNonGp: note.isNonGp,
        typedCustomer: note.customer ? null : { name: note.customerName, phone: note.customerPhone },
        items: note.items,
      }}
      initial={{
        // A GP item's owner pays; a non-GP one's customer is picked (or created first).
        customerId: note.customer?.id ?? "",
        paymentMethod: "",
        paymentDetails: "",
        // Today in the company's timezone.
        dueDate: new Date().toLocaleDateString("en-CA", { timeZone: settings?.timezone }),
        notes: "",
        serviceCharge: (saved.serviceCharge ?? 0).toFixed(2),
        // Each part at its product's price; 0 for a warranty repair is typed in.
        lines: saved.parts.map((part) => ({
          productId: part.productId,
          sku: part.product.sku,
          title: part.product.title,
          quantity: part.quantity,
          unitPrice: priceOf(part.productId).toFixed(2),
        })),
      }}
      onSubmit={(fields) =>
        createInvoice.mutate({ ...fields, repairId: saved.id }, { onSuccess: (created) => navigate(`/repair-invoices/${created.id}`, { replace: true }) })
      }
    />
  )
}

// Shared by the create and edit pages. Saves a draft: its PDF is the customer's price, and it is finalized once paid.
// The totals here are a preview; the server works out the saved ones.
export function RepairInvoiceForm({ title, submitLabel, back, pending, job, initial, isEdit = false, onSubmit }: RepairInvoiceFormProps) {
  const format = useFormat()
  const can = useCan()

  // Without it the prices are the server's to keep (the product's, the repair's charge), so they aren't sent: a stale
  // product price in this browser can't then be refused as a change (plan D27).
  const mayChangePrices = can("REPAIR_INVOICES.CHANGE_PRICES")

  const { data: settings } = useSettings()

  const vatRate = settings?.vatRate ?? 0

  const form = useForm<RepairInvoiceValues>({ resolver: zodResolver(schema), defaultValues: initial })

  const paymentMethod = useWatch({ control: form.control, name: "paymentMethod" })

  const detailsLabel = paymentMethod ? paymentDetailsLabels[paymentMethod] : undefined

  const lines = useWatch({ control: form.control, name: "lines" })

  const serviceCharge = useWatch({ control: form.control, name: "serviceCharge" })

  // A part is a line with no discount; the service charge is one more, of quantity 1 (the server's sums, the same way).
  const amounts = useMemo(() => {
    const line = (price: string, quantity: number) =>
      lineAmounts({ price: Number(price) || 0, quantity: String(quantity), specialPrice: "", discount: "", discountType: "fixed" }, vatRate)
    return { parts: lines.map((each) => line(each.unitPrice, each.quantity)), service: line(serviceCharge, 1) }
  }, [lines, serviceCharge, vatRate])

  const all = [...amounts.parts, amounts.service]

  const sum = (pick: (line: ReturnType<typeof lineAmounts>) => number) => all.reduce((total, line) => total + pick(line), 0)

  const submit = (values: RepairInvoiceValues) =>
    onSubmit({
      customerId: values.customerId,
      // Checked by the schema.
      paymentMethod: values.paymentMethod as PaymentMethod,
      paymentDetails: (paymentDetailsLabels[values.paymentMethod as PaymentMethod] && values.paymentDetails) || null,
      dueDate: values.dueDate,
      notes: values.notes || null,
      ...(mayChangePrices && {
        serviceCharge: Number(values.serviceCharge),
        prices: values.lines.map((line) => ({ productId: line.productId, unitPrice: Number(line.unitPrice) })),
      }),
    })

  return (
    <Form {...form}>
      <TopBarActions>
        <BackButton to={back.to} label={back.label} />
        {/* The top bar is outside the <form>; the `form` attribute ties the button to it. */}
        <TopBarButton
          tone="main"
          type="submit"
          form="repair-invoice-form"
          icon={SaveIcon}
          label={pending ? "Saving…" : submitLabel}
          disabled={pending || (isEdit && !form.formState.isDirty)}
        />
      </TopBarActions>
      <form id="repair-invoice-form" onSubmit={form.handleSubmit(submit)} className="mx-auto max-w-6xl space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <Card className="gap-0 divide-y py-0 shadow-card">
          <FormSection
            title="Repair"
            description={`Repair ${job.repairNumber}, from repair received note ${job.repairReceivedNoteNumber}.`}
            icon={ClipboardListIcon}
            tone="violet"
          >
            <div className="space-y-1 text-sm sm:col-span-2 lg:col-span-3">
              <p className="text-muted-foreground">Items repaired</p>
              <ul className="space-y-0.5">
                {job.items.map((item, index) => (
                  <li key={index}>
                    {item.model}
                    {item.serialNumber && <span className="ml-2 font-mono text-xs text-muted-foreground">{item.serialNumber}</span>}
                  </li>
                ))}
              </ul>
            </div>
          </FormSection>
          <FormSection
            title="Customer"
            description={job.isNonGp ? "Bought elsewhere: pick the customer who pays, or create them first." : "Who pays: the item's owner by default."}
            icon={UserIcon}
            tone="blue"
          >
            <FormField
              control={form.control}
              name="customerId"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>
                    Customer
                    <RequiredMark />
                  </FormLabel>
                  <FormControl>
                    <CustomerPicker value={field.value} onChange={field.onChange} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {job.typedCustomer && (
              <div className="space-y-1 text-sm">
                <p className="text-muted-foreground">On the repair received note</p>
                <p className="font-medium">{job.typedCustomer.name}</p>
                {job.typedCustomer.phone && <p className="tabular-nums">{job.typedCustomer.phone}</p>}
              </div>
            )}
          </FormSection>
          <FormSection title="Payment" description="It is invoiced once paid." icon={BanknoteIcon} tone="teal">
            <FormField
              control={form.control}
              name="paymentMethod"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Payment method
                    <RequiredMark />
                  </FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Choose how it was paid" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {Object.entries(paymentMethodLabels).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            {detailsLabel && (
              <FormField
                control={form.control}
                name="paymentDetails"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{detailsLabel}</FormLabel>
                    <FormControl>
                      <Input placeholder={paymentMethod === "cheque" ? "e.g. 123456 - ABC Bank" : "e.g. ABC Bank"} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <FormField
              control={form.control}
              name="dueDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Due date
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
              name="notes"
              render={({ field }) => (
                <FormItem className="sm:col-span-2 lg:col-span-3">
                  <FormLabel>Notes</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Customer collects on Friday (internal, not printed)" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </FormSection>
          <section className="space-y-4 p-5">
            <div className="flex items-start gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-chart-3/18 text-chart-3">
                <PackageIcon className="size-4" />
              </span>
              <div>
                <h2 className="font-medium">Charges</h2>
                <p className="text-xs text-muted-foreground">
                  The repair&apos;s spare parts and its service charge, without VAT.{" "}
                  {mayChangePrices
                    ? "Enter 0 for what the customer doesn't pay (e.g. under warranty)."
                    : "Each part at its product's price and the repair's charge: only someone allowed to change prices can change them."}
                </p>
              </div>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead className="text-right">Quantity</TableHead>
                  <TableHead>Unit price</TableHead>
                  <TableHead className="text-right">VAT ({vatRate}%)</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {initial.lines.map((line, index) => (
                  <TableRow key={line.productId}>
                    <TableCell className="max-w-72 align-top whitespace-normal">
                      <span className="block font-medium">{line.sku}</span>
                      <span className="block text-sm">{line.title}</span>
                    </TableCell>
                    <TableCell className="text-right align-top tabular-nums">{line.quantity}</TableCell>
                    <TableCell className="align-top">
                      <FormField
                        control={form.control}
                        name={`lines.${index}.unitPrice`}
                        render={({ field }) => (
                          <FormItem>
                            <FormControl>
                              <Input className="w-36" inputMode="decimal" aria-label={`Unit price of ${line.sku}`} disabled={!mayChangePrices} {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </TableCell>
                    <TableCell className="text-right align-top tabular-nums">{format.money(amounts.parts[index]?.tax ?? 0)}</TableCell>
                    <TableCell className="text-right align-top tabular-nums">{format.money(amounts.parts[index]?.total ?? 0)}</TableCell>
                  </TableRow>
                ))}
                <TableRow>
                  <TableCell className="align-top font-medium">
                    Service charge
                    <RequiredMark />
                  </TableCell>
                  <TableCell />
                  <TableCell className="align-top">
                    <FormField
                      control={form.control}
                      name="serviceCharge"
                      render={({ field }) => (
                        <FormItem>
                          <FormControl>
                            <Input className="w-36" inputMode="decimal" aria-label="Service charge" disabled={!mayChangePrices} {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </TableCell>
                  <TableCell className="text-right align-top tabular-nums">{format.money(amounts.service.tax)}</TableCell>
                  <TableCell className="text-right align-top tabular-nums">{format.money(amounts.service.total)}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
            <dl className="ml-auto w-full max-w-xs space-y-1 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd className="tabular-nums">{format.money(sum((line) => line.subtotal))}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">VAT ({vatRate}%)</dt>
                <dd className="tabular-nums">{format.money(sum((line) => line.tax))}</dd>
              </div>
              <div className="flex justify-between border-t pt-1 font-semibold">
                <dt>Total</dt>
                <dd className="tabular-nums">{format.money(sum((line) => line.total))}</dd>
              </div>
            </dl>
          </section>
        </Card>
      </form>
    </Form>
  )
}

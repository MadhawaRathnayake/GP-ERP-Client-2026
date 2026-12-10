import { CopyIcon, EllipsisIcon, PencilIcon, RotateCcwIcon, Trash2Icon } from "lucide-react"
import { useState, type ReactNode } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"

import { useCan } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { DetailSkeleton, Empty } from "@/components/DetailCard"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { useCountryName } from "@/pages/Countries/api"

import { useCustomer, useDeleteCustomer, useUpdateCustomer } from "./api"

const typeLabels = { B2B: "Business (B2B)", B2C: "Person (B2C)" }

// The frosted look of the header buttons over the scene band.
const glass = "h-10 rounded-xl border border-foreground/10 bg-card/60 px-3 shadow-xs hover:bg-card"

export function CustomerPage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const can = useCan()
  const format = useFormat()
  const countryName = useCountryName()
  const { data: customer, isPending, isError, error } = useCustomer(id)
  const deleteCustomer = useDeleteCustomer()
  const updateCustomer = useUpdateCustomer()
  const [confirmDelete, setConfirmDelete] = useState(false)

  if (isPending || isError) {
    return (
      <div className="mx-auto max-w-6xl">
        <TopBarActions>
          <BackButton to="/customers" label="Customers" />
        </TopBarActions>
        {isPending ? <DetailSkeleton label="Loading customer" /> : <QueryError error={error} />}
      </div>
    )
  }

  // Set by the system from invoices: active = invoiced in the last 6 months, dormant = nothing for over 18 months.
  const activity = customer.isDormant
    ? { label: "Dormant", dot: "bg-chart-3", text: "text-chart-3 bg-chart-3/10" }
    : customer.isActive
      ? { label: "Active", dot: "bg-status-confirmed", text: "text-status-confirmed bg-status-confirmed/10" }
      : { label: "Inactive", dot: "bg-muted-foreground/60", text: "text-muted-foreground bg-muted" }
  const name = customer.type === "B2C" && customer.title ? `${customer.title} ${customer.name}` : customer.name
  const address = [customer.houseNumber, customer.street, customer.city].filter(Boolean).join(", ")
  const region = [customer.district, customer.province].filter(Boolean).join(", ")
  const place = [customer.city, customer.district && `${customer.district} district`].filter(Boolean).join(", ")
  const canDelete = !customer.isDeleted && can("CUSTOMERS.DELETE")
  const canRestore = customer.isDeleted && can("CUSTOMERS.EDIT")
  const phoneLinks = (phones: string[]) =>
    phones.length > 0 && (
      <span className="flex flex-wrap gap-x-4 gap-y-1">
        {phones.map((phone) => (
          <a key={phone} href={`tel:${phone}`} className="text-primary tabular-nums hover:underline">
            {phone}
          </a>
        ))}
      </span>
    )

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <TopBarActions>
        <BackButton to="/customers" label="Customers" />
      </TopBarActions>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border bg-card px-2 py-1 font-mono text-xs font-medium">{customer.code}</span>
            <span className="rounded-full border px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
              {typeLabels[customer.type]}
            </span>
            <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium", activity.text)}>
              <span className={cn("size-1.5 rounded-full", activity.dot)} />
              {activity.label}
            </span>
            {customer.isDeleted && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-medium text-destructive">
                <span className="size-1.5 rounded-full bg-destructive" />
                Deleted
              </span>
            )}
          </div>
          <h1 className="text-3xl font-semibold tracking-tight break-words">{name}</h1>
          <p className="text-sm text-muted-foreground">
            {place ? `${place} · ` : ""}Customer since {format.date(customer.createdAt)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canRestore && (
            <Button
              variant="outline"
              className={glass}
              disabled={updateCustomer.isPending}
              onClick={() => updateCustomer.mutate({ id: customer.id, isDeleted: false })}
            >
              <RotateCcwIcon />
              Restore
            </Button>
          )}
          {canDelete && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className={cn(glass, "w-10 px-0")} aria-label="More actions">
                  <EllipsisIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
                  <Trash2Icon />
                  Delete customer
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {can("CUSTOMERS.EDIT") && (
            <Button variant="strong" className="h-10 px-4" asChild>
              <Link to={`/customers/${customer.id}/edit`}>
                <PencilIcon />
                Edit
              </Link>
            </Button>
          )}
        </div>
      </div>

      {customer.isCommissioned && (
        <p className="flex items-center gap-2.5 rounded-xl bg-chart-3/10 px-4 py-2.5 text-sm text-chart-3">
          <span className="size-1.5 shrink-0 rounded-full bg-chart-3" />
          <span>
            <span className="font-semibold">Commissioned customer.</span> Gets special offers on large or frequent orders.
            Sales staff see this on the quotation form.
          </span>
        </p>
      )}

      <div className="grid divide-y rounded-xl border bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <Stat label="Invoices" value={customer.totalInvoices.toLocaleString()} />
        <Stat label="Last invoice" value={customer.lastInvoiceDate ? format.date(customer.lastInvoiceDate) : "None yet"} />
        <Stat label="Customer since" value={format.date(customer.createdAt)} />
      </div>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="space-y-8">
          <Section title="Contact">
            <Row label="Phone" copy={customer.phones.join(", ")}>
              {phoneLinks(customer.phones)}
            </Row>
            <Row label="Email" copy={customer.email}>
              {customer.email && (
                <a href={`mailto:${customer.email}`} className="break-all text-primary hover:underline">
                  {customer.email}
                </a>
              )}
            </Row>
            <Row label="Contact person">{customer.contactPerson}</Row>
            <Row label="Contact phone" copy={customer.contactPhones.join(", ")}>
              {phoneLinks(customer.contactPhones)}
            </Row>
          </Section>

          <Section title="Address">
            <Row label="Address" copy={address}>
              {address}
            </Row>
            <Row label="District">{region}</Row>
            <Row label="Country">{countryName(customer.country)}</Row>
          </Section>

          <Section title="Tax and registration">
            <Row label="VAT number" copy={customer.vatNumber}>
              {customer.vatNumber}
            </Row>
            <Row label="TIN number" copy={customer.tinNumber}>
              {customer.tinNumber}
            </Row>
            <Row label="PV number" copy={customer.pvNumber}>
              {customer.pvNumber}
            </Row>
          </Section>
        </div>

        <div className="space-y-8">
          <section className="space-y-2">
            <h2 className="text-sm font-semibold">Notes</h2>
            {customer.notes ? (
              <p className="rounded-lg bg-muted/50 px-3.5 py-3 text-sm whitespace-pre-line">{customer.notes}</p>
            ) : (
              <p className="text-sm text-muted-foreground">No notes.</p>
            )}
          </section>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Created {format.dateTime(customer.createdAt)}
            <br />
            {customer.modifiedAt ? `Last changed ${format.dateTime(customer.modifiedAt)}` : "Not changed since"}
          </p>
        </div>
      </div>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {customer.code}?</DialogTitle>
            <DialogDescription>
              It is hidden from the customers list and keeps its history. You can restore it from this page.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button
              variant="destructive"
              disabled={deleteCustomer.isPending}
              onClick={() =>
                deleteCustomer.mutate(customer.id, { onSuccess: () => navigate("/customers", { replace: true }) })
              }
            >
              {deleteCustomer.isPending ? "Deleting…" : "Delete customer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-0.5 px-5 py-3.5">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
    </div>
  )
}

// Section and Row match the supplier page's (`SupplierPage.tsx`); change both together.
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-1.5 text-sm font-semibold">{title}</h2>
      <dl className="divide-y border-y">{children}</dl>
    </section>
  )
}

// One detail: the label on the left, the value (or a dash) on the right, and a Copy button for values people paste
// into emails and other systems.
function Row({ label, copy, children }: { label: string; copy?: string | null; children: ReactNode }) {
  const empty = children === null || children === undefined || children === false || children === ""
  return (
    <div className="grid gap-1 py-2.5 text-sm sm:grid-cols-[10rem_1fr] sm:gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex min-w-0 items-center gap-2">
        {empty ? <Empty /> : children}
        {!empty && copy && (
          <Button
            variant="ghost"
            size="icon-xs"
            className="text-muted-foreground"
            aria-label={`Copy ${label.toLowerCase()}`}
            onClick={() =>
              navigator.clipboard.writeText(copy).then(
                () => toast.success(`${label} copied`),
                () => toast.error("Couldn't copy. Select the text and copy it instead."),
              )
            }
          >
            <CopyIcon />
          </Button>
        )}
      </dd>
    </div>
  )
}
